---
tc: MB02-008
screen: MB02 - Member management
evidence: bugs/mb02-member-management/evidence/MB02-008-1.png
severity: Medium (simple functional bug)
classification: Functional
environment: QA
backlog: MBRMOCK-1
---
### 🐞 [Member management] The list also shows Active members when filtering by status "Inactive"

**🖥️ Environment:**
- `Chrome (Playwright), macOS — QA http://127.0.0.1:4311 — 2026-10-18 21:40`

**📋 Pre-condition:**
- The user has logged in as Admin and is on the Member list screen {Domain}/members

**📝 Steps to reproduce:**
1. Select "Inactive" in [Status]
2. Click [Search]

**❌ Actual Result:**
- **Rows with the status "Active" are displayed together with the "Inactive" rows**
- The filter has no effect for "Inactive"

**✅ Expected Result:**
- Every row in the table has the status "Inactive"

**🎯 Impact:**
- Admin cannot rely on the status filter to find inactive members.

**📎 Evidence:**
- Spec: spec/Member-management-spec.md — "[Status] filter All / Active / Inactive"
