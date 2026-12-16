# Smoke Test Checklist — Members

**Version**: 1.0.0  
**Date**: 2026-10-19  
**Feature / Module**: Member management  
**Screens covered**: Sign in, Member list, Change password  
**Total items**: 6  
**Prepared by**: Claude Code, following ai-qc-framework smoke-test-checklist skill v1.0.0 (demo project)  

---

## Checklist

| ID | Function/Screen | Category | Sub-Category | Main Case | Result 2026-10-19 | Tester | Note | Result 2026-10-28 | Tester | Note |
| ---- | ----------------- | ---------- | -------------- | ----------- | ------ | ------ | ------ | ------ | ------ | ------ |
| SMK-MBR-001 | Sign in | Core Flow | Admin Sign in | Enter admin email and password, click Sign in → Member management screen opens |  |  |  | Passed | Auto (Playwright) |  |
| SMK-MBR-002 | Sign in | Core Flow | User Sign in | Enter user email and password, click Sign in → Member management screen opens |  |  |  | Passed | Auto (Playwright) |  |
| SMK-MBR-003 | Member list | Navigation | Screen Access | Click Members in the main menu → Member list opens |  |  |  | Not Run | Auto (Playwright) | MB02-001 not in this run |
| SMK-MBR-004 | Member list | Data Display | Pagination | Open the list → 10 rows per page with "Page 1 of 3" |  |  |  | Not Run | Auto (Playwright) | MB02-002 not in this run |
| SMK-MBR-005 | Member list | Core Flow | Search | Search a keyword that matches nothing → "No data" shown |  |  |  | Not Run | Auto (Playwright) | MB02-007 not in this run |
| SMK-MBR-006 | Member list | Core Flow | Member Creation | Submit a valid name and email → new member created and "Member created" shown |  |  |  | Not Run | Auto (Playwright) | MB02-009 not in this run |

---

## Summary

| Category | Count |
|----------|-------|
| UI | 0 |
| Navigation | 1 |
| Data Display | 1 |
| Core Flow | 4 |
| Action | 0 |
