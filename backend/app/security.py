"""Protections of the API, which only the Next.js server may call."""

import hashlib
import hmac
from functools import cache
from ipaddress import ip_network
from typing import Annotated

from fastapi import Depends, Header, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import IPvAnyAddress

from app.config import ApiSettings

get_settings = cache(ApiSettings)


def require_token(
    credentials: Annotated[HTTPAuthorizationCredentials, Depends(HTTPBearer())],
) -> None:
    expected = get_settings().api_token.get_secret_value()
    if not hmac.compare_digest(credentials.credentials.encode(), expected.encode()):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED)


def hash_client(x_client_ip: Annotated[IPvAnyAddress, Header()]) -> str:
    """Identify a visitor without storing their address."""
    ip = getattr(x_client_ip, "ipv4_mapped", None) or x_client_ip
    # One IPv6 subscriber owns a whole /64 network.
    network = ip_network(f"{ip}/{32 if ip.version == 4 else 64}", strict=False)
    key = get_settings().api_token.get_secret_value().encode()
    return hmac.new(key, str(network).encode(), hashlib.sha256).hexdigest()
