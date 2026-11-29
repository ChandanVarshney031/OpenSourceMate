"""GitHub OAuth authentication routes.

Supports the current cookie-based session API and compatibility routes from the
original Issue #437 implementation.
"""

import secrets
from urllib.parse import urlencode

import httpx
from fastapi import APIRouter, Cookie, HTTPException, Query, Request, Response
from fastapi.responses import RedirectResponse

from app.config import get_settings
from app.schemas.serializers import AuthLogoutSerializer, AuthSessionSerializer
from app.services.auth_service import (
    COOKIE_NAME,
    create_session_token,
    read_session_token,
)
from app.services.session_service import SESSION_COOKIE_NAME, session_store
from app.utils.logging import get_logger

logger = get_logger("app.api.routes.auth")

router = APIRouter(prefix="/auth", tags=["auth"])

GITHUB_OAUTH_AUTHORIZE_URL = "https://github.com/login/oauth/authorize"
GITHUB_OAUTH_TOKEN_URL = "https://github.com/login/oauth/access_token"
GITHUB_USER_API_URL = "https://api.github.com/user"
MINIMUM_READ_ONLY_SCOPE = "read:user"


def _oauth_settings():
    settings = get_settings()
    client_id = settings.github_client_id or settings.github_oauth_client_id
    client_secret = settings.github_client_secret or settings.github_oauth_client_secret
    redirect_uri = settings.oauth_redirect_uri or settings.github_oauth_redirect_uri
    session_ttl = settings.oauth_session_max_age_seconds
    return settings, client_id, client_secret, redirect_uri, session_ttl


@router.get("/login", summary="Initiate GitHub OAuth sign-in")
async def github_login(request: Request):
    settings, client_id, _, redirect_uri, _ = _oauth_settings()
    if not client_id:
        raise HTTPException(status_code=503, detail="GitHub OAuth is not configured on this server.")

    state = secrets.token_urlsafe(24)
    params = {
        "client_id": client_id,
        "state": state,
        "scope": MINIMUM_READ_ONLY_SCOPE,
    }
    if redirect_uri:
        params["redirect_uri"] = redirect_uri

    response = RedirectResponse(
        url=f"{GITHUB_OAUTH_AUTHORIZE_URL}?{urlencode(params)}",
        status_code=307,
    )
    response.set_cookie(
        key="osm_oauth_state",
        value=state,
        max_age=600,
        httponly=True,
        samesite="lax",
        secure=settings.is_production,
        path="/",
    )
    return response


@router.get("/github/login", summary="Initiate GitHub OAuth sign-in (compatibility route)")
async def github_oauth_login():
    settings, client_id, client_secret, _, _ = _oauth_settings()
    if not client_id or not client_secret:
        raise HTTPException(status_code=503, detail="GitHub OAuth sign-in is not configured on this server.")

    state = session_store.create_oauth_state()
    params = urlencode(
        {
            "client_id": client_id,
            "redirect_uri": _oauth_settings()[3],
            "scope": MINIMUM_READ_ONLY_SCOPE,
            "state": state,
        }
    )
    return RedirectResponse(
        url=f"{GITHUB_OAUTH_AUTHORIZE_URL}?{params}",
        status_code=302,
    )


@router.get("/callback", summary="GitHub OAuth callback handler")
async def github_callback(
    request: Request,
    response: Response,
    code: str = Query(..., description="OAuth code from GitHub"),
    state: str = Query(..., description="OAuth state from GitHub"),
    osm_oauth_state: str | None = Cookie(default=None),
):
    settings, client_id, client_secret, redirect_uri, session_ttl = _oauth_settings()
    if not client_id or not client_secret:
        raise HTTPException(status_code=503, detail="OAuth credentials not configured.")
    if not osm_oauth_state or state != osm_oauth_state:
        raise HTTPException(status_code=400, detail="Invalid OAuth state parameter.")

    token_data = {
        "client_id": client_id,
        "client_secret": client_secret,
        "code": code,
    }
    if redirect_uri:
        token_data["redirect_uri"] = redirect_uri

    async with httpx.AsyncClient(timeout=10.0) as client:
        token_res = await client.post(
            GITHUB_OAUTH_TOKEN_URL,
            data=token_data,
            headers={"Accept": "application/json"},
        )
        if token_res.status_code != 200:
            raise HTTPException(status_code=400, detail="Failed to exchange OAuth code.")
        token_json = token_res.json()

    access_token = token_json.get("access_token")
    if not access_token:
        error_msg = token_json.get("error_description") or "Access token not received from GitHub."
        raise HTTPException(status_code=400, detail=error_msg)

    async with httpx.AsyncClient(timeout=10.0) as client:
        user_res = await client.get(
            GITHUB_USER_API_URL,
            headers={
                "Authorization": f"Bearer {access_token}",
                "Accept": "application/vnd.github+json",
            },
        )
    user_info = user_res.json() if user_res.status_code == 200 else {}
    username = user_info.get("login") or "anonymous"
    avatar_url = user_info.get("avatar_url") or ""

    session_token = create_session_token(
        {"token": access_token, "username": username, "avatar_url": avatar_url},
        max_age_seconds=session_ttl,
    )
    redirect_resp = RedirectResponse(
        url=f"{settings.frontend_url.rstrip('/')}/?signed_in=true",
        status_code=303,
    )
    redirect_resp.delete_cookie("osm_oauth_state", path="/")
    redirect_resp.set_cookie(
        key=COOKIE_NAME,
        value=session_token,
        max_age=session_ttl,
        httponly=True,
        samesite="lax",
        secure=settings.is_production,
        path="/",
    )
    return redirect_resp


@router.get("/github/callback", summary="GitHub OAuth callback handler (compatibility route)")
async def github_oauth_callback(
    code: str | None = Query(default=None),
    state: str | None = Query(default=None),
    error: str | None = Query(default=None),
):
    settings, client_id, client_secret, redirect_uri, session_ttl = _oauth_settings()
    if error:
        return RedirectResponse(
            url=f"{settings.frontend_url.rstrip('/')}/?auth=cancelled",
            status_code=302,
        )
    if not code or not session_store.consume_oauth_state(state):
        raise HTTPException(status_code=400, detail="Invalid or expired OAuth state.")
    if not client_id or not client_secret:
        raise HTTPException(status_code=503, detail="GitHub OAuth sign-in is not configured on this server.")

    async with httpx.AsyncClient(timeout=10.0) as client:
        token_resp = await client.post(
            GITHUB_OAUTH_TOKEN_URL,
            headers={"Accept": "application/json"},
            data={
                "client_id": client_id,
                "client_secret": client_secret,
                "code": code,
                "redirect_uri": redirect_uri,
            },
        )
        if token_resp.status_code != 200:
            raise HTTPException(status_code=502, detail="Failed to exchange GitHub OAuth authorization code.")
        access_token = token_resp.json().get("access_token")
        if not access_token:
            raise HTTPException(status_code=400, detail="GitHub OAuth response did not include an access token.")

        user_resp = await client.get(
            GITHUB_USER_API_URL,
            headers={
                "Accept": "application/vnd.github+json",
                "Authorization": f"Bearer {access_token}",
            },
        )
        if user_resp.status_code != 200:
            raise HTTPException(status_code=502, detail="Failed to fetch signed-in GitHub user profile.")
        user_data = user_resp.json()

    username = user_data.get("login")
    if not username:
        raise HTTPException(status_code=502, detail="GitHub user profile did not include a username.")

    session_id = session_store.create_session(
        access_token=access_token,
        username=username,
        avatar_url=user_data.get("avatar_url"),
        ttl_seconds=session_ttl,
    )
    redirect_response = RedirectResponse(
        url=f"{settings.frontend_url.rstrip('/')}/?auth=signed_in",
        status_code=302,
    )
    redirect_response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=session_id,
        httponly=True,
        samesite="lax",
        secure=settings.is_production,
        max_age=session_ttl,
        path="/",
    )
    return redirect_response


@router.get("/me", summary="Get current signed-in user status")
async def get_current_user_status(request: Request):
    raw_cookie = request.cookies.get(COOKIE_NAME)
    session = read_session_token(raw_cookie) if raw_cookie else None
    if not session or not session.get("token"):
        return {
            "authenticated": False,
            "username": None,
            "avatar_url": None,
            "using_visitor_token": False,
        }
    return {
        "authenticated": True,
        "username": session.get("username"),
        "avatar_url": session.get("avatar_url"),
        "using_visitor_token": True,
    }


@router.get("/session", response_model=AuthSessionSerializer)
async def get_auth_session(request: Request):
    session_id = request.cookies.get(SESSION_COOKIE_NAME)
    session = session_store.get_session(session_id)
    if session is None:
        return {"authenticated": False, "username": None, "avatar_url": None}
    return {
        "authenticated": True,
        "username": session.username,
        "avatar_url": session.avatar_url,
    }


@router.post("/logout", summary="Sign out and clear session cookie")
async def logout(request: Request, response: Response):
    session_id = request.cookies.get(SESSION_COOKIE_NAME)
    session_store.delete_session(session_id)
    response.delete_cookie(key=COOKIE_NAME, path="/")
    response.delete_cookie(key=SESSION_COOKIE_NAME, path="/")
    return {
        "authenticated": False,
        "signed_out": True,
    }
