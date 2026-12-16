# Member management (Demo Members)

## Sign in ({Domain}/login)
- Basic authentication is required before the page opens.
- Email + password. Empty email → "Email is required"; empty password → "Password is required"; wrong → "Invalid email or password".
- Accounts: Admin and User. After sign in both go to {Domain}/members. [Logout] returns to {Domain}/login.

## Member list ({Domain}/members)
- Main menu: [Members], [Change password], role label, [Logout]. Heading "Member management".
- List: **10 members per page**; indicator "Page X of Y"; [Previous] / [Next].
- Search: [Keyword] partial match on name, not case-sensitive; [Status] filter All / Active / Inactive. No match → "No data".
- Admin only: [Create member] link and [Delete] buttons. [Delete] asks "Delete this member?" (OK / Cancel); OK shows "Member deleted".
- User: no [Create member], no [Delete]; opening {Domain}/members/new directly → "403 Forbidden".
- There is NO CSV export in this version.

## Create member ({Domain}/members/new, Admin only)
- [Name] required; [Email] required, valid format, unique. Errors: "Name is required", "Email is required", "Email format is invalid", "This email already exists".
- [Save] creates the member and shows "Member created" on the list.

## Change password ({Domain}/password)
- [Current password], [New password], [Confirm new password]; [Update].
- Errors: "Current password is required", "Current password is incorrect", "New password is required", "New password must be at least 8 characters", "New password must be different from the current password", "Confirm password does not match".
- Success: "Password updated" — the password of the account really changes.
