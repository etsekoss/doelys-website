"""Interactive local account maintenance. Never accepts passwords as command arguments."""

import argparse
import getpass
import sys

import pyotp
from pydantic import TypeAdapter, ValidationError
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db import get_engine
from app.schemas.auth import Username
from app.services.admin_accounts import (
    account_exists,
    create_account,
    maintain_account,
    validate_password,
)
from app.services.auth import AuthError, cipher, now, totp_counter


def read_password() -> str:
    password = getpass.getpass("Password (15-128 characters): ")
    validate_password(password)
    if getpass.getpass("Confirm password: ") != password:
        raise ValueError("Passwords do not match")
    return password


def enroll_factor(username: str) -> tuple[str, int]:
    secret = pyotp.random_base32()
    print("Add this private key to your authenticator. Do not share or log it:")
    print(secret)
    print(pyotp.TOTP(secret).provisioning_uri(name=username, issuer_name="DOELYS"))
    code = getpass.getpass("Current authenticator code: ").strip()
    counter = totp_counter(secret, code, now(), -1)
    if counter is None:
        raise ValueError("Authenticator code did not match; nothing was saved")
    return secret, counter


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "action", choices=["create", "set-password", "reset-mfa", "set-role", "disable", "enable"]
    )
    parser.add_argument("username")
    parser.add_argument("--role", choices=["admin", "editor", "marketing", "recruiter"])
    args = parser.parse_args()
    if not sys.stdin.isatty() or not sys.stdout.isatty():
        parser.exit(2, "Use an interactive terminal; secrets must not be piped to logs.\n")
    try:
        username = TypeAdapter(Username).validate_python(args.username.strip().lower())
        cipher()
        if args.action in {"create", "set-role"} and args.role is None:
            raise ValueError("--role is required")
        with Session(get_engine()) as session:
            exists = account_exists(session, username)
            if args.action == "create" and exists:
                raise ValueError("Account already exists")
            if args.action != "create" and not exists:
                raise ValueError("Account not found")
            password = read_password() if args.action in {"create", "set-password"} else ""
            secret, counter = (
                enroll_factor(username) if args.action in {"create", "reset-mfa"} else ("", -1)
            )
            if args.action == "create":
                codes = create_account(
                    session, username, password, secret, counter, args.role or "admin"
                )
            else:
                codes = maintain_account(
                    session,
                    username,
                    args.action,
                    password=password,
                    secret=secret,
                    counter=counter,
                    role=args.role,
                )
        print("Account updated. Existing sessions were revoked where applicable.")
        if codes:
            print("Save these recovery codes offline; they are displayed only once:")
            print("\n".join(codes))
            print("Wait for a new authenticator code before signing in.")
    except ValueError, ValidationError, IntegrityError, AuthError:
        parser.exit(
            2, "Operation refused. Check the configuration and inputs; no secrets are logged.\n"
        )


if __name__ == "__main__":
    main()
