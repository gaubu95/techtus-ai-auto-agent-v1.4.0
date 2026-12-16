---
tc: MB02-005
screen: MB02 - Member management
evidence: bugs/mb02-member-management/evidence/MB02-005-1.png
severity: Low (search result differs from test case)
classification: Functional
environment: QA
backlog: MBRMOCK-2
---
### 🐞 [Member management] Searching by part of a name "Yama" shows 3 members instead of 2

**🖥️ Environment:**
- `Chrome (Playwright), macOS — QA http://127.0.0.1:4311 — 2026-10-28 19:19`

**📋 Pre-condition:**
- The user has logged in as Admin and is on the Member list screen {Domain}/members

**📝 Steps to reproduce:**
1. Enter "Yama" in [Keyword]
2. Click [Search]

**❌ Actual Result:**
- **3 rows are displayed: "Yamamoto Hina", "Yamada Taro" and "Yamaguchi Emi"**

**✅ Expected Result:**
- 2 rows are displayed: "Yamamoto Hina" and "Yamada Taro"

**🎯 Impact:**
- The search result does not match the test case; "Yamaguchi Emi" is shown although it is not expected.

**📎 Evidence:**
- Spec: spec/Member-management-spec.md — "[Keyword] partial match on name, not case-sensitive" (by this rule "Yamaguchi Emi" also matches "Yama"; the test case may be outdated — please confirm with BA)
