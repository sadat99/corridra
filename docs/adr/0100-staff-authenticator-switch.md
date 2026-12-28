# ADR-100: One database switch for the staff authenticator

Status: Accepted, 28 December 2026. Owner decision.

## Decision

1. `identity.authenticator_switch` holds one row. Installing the module says "required" and changes nothing.
2. While it says "not required", password sign-in is not followed by a code, and every team session is recorded as
   verified (method `waived`), so the existing database checks keep their own text and pass.
3. Turning it on again ends every waived session. People sign in again with a code.
4. Only the database owner can change it: `SELECT identity.set_authenticator_required(true, '<reason>');`
5. A missing or unreadable switch means "required".

Amends ADR-020 (authenticator step-up) only while the switch is off.

While it is off, an enrolled authenticator cannot be read, replaced or removed. Someone with no authenticator yet still
enrols once. The module is installed by an owner-run database step, not by the installer workflow; a database without it
keeps the code required.

Run the switch call on its own, not inside an open transaction: team sign-ins wait until the change commits.

## Not changed

Roles, row rules, tenant isolation, session expiry, disabled accounts, customer sign-in, money and event records.
A new team invitation still sets up an authenticator during first setup.

## Operating note

While the switch is off, a team account is protected by its password only. The current setting is held in the database and
is not recorded in this repository.
