# RetailLoop Multi-Tenant Security Specification

## 1. Data Invariants
1. **Strict Tenant Isolation**: Every retail record (`branches`, `products`, `inventory`, `orders`, `customers`, `coupons`, `couponRedemptions`, `campaigns`, `rewards`, `loyaltyTransactions`, `referrals`, `staff`, `attendance`, `suppliers`, `purchases`, `stockTransfers`, `dailyClosings`, `restockLogs`, `auditLogs`) belongs to `/businesses/{businessId}` and carries `businessId == businessId`. No user who is not an active member of `/businesses/{businessId}/members/{request.auth.uid}` can read, list, create, update, or delete any record in that tenant.
2. **RBAC Role Authority**:
   - `Owner`: Full control over business profile, settings, branches, staff/members, invite codes, audit logs, and all operational modules.
   - `Store Manager`: Full operational control across products, inventory, orders/refunds, customers, marketing, coupons, loyalty, referrals, attendance, suppliers, transfers, daily closings, and staff/invite codes (cannot change `ownerUid` or delete the business).
   - `Senior Stylist` / `POS Associate`: Can read operational data for their business, create POS orders, register/update customers & checklists, redeem coupons/loyalty, record staff check-in/out attendance, and write immutable audit logs. Cannot mutate business settings, branches, staff roles, invite codes, or delete financial/audit records.
3. **Immutable Fields & Temporal Integrity**:
   - `id`, `businessId`, `ownerUid`, `createdAt`, and `actorUid` are immutable after creation.
   - `createdAt == request.time` on create; `updatedAt == request.time` on update.
   - `auditLogs`, `couponRedemptions`, `loyaltyTransactions`, and `dailyClosings` are append-only (`allow update, delete: if false` except admin override on closings if needed, or strictly append-only).
4. **PII & Invite Code Isolation**:
   - `/users/{uid}` is strictly readable and writable only by `request.auth.uid == uid` (with verified email on writes) or bootstrapped admin.
   - `/inviteCodes/{code}` never exposes `allow list` (prevents enumeration); only single-doc `get` by exact code or Owner/Manager query scoped by `resource.data.businessId`.
5. **Payload Bounds & Path Hardening**:
   - Every `{id}` path segment matches `^[a-zA-Z0-9_\-]+$` and `<= 128` chars.
   - Every string field enforces strict `.size() <= MAX` limits; every array enforces `.size() <= MAX`.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Cross-Tenant Read**: Signed-in user in `biz-A` tries to `get` `/businesses/biz-B/customers/cust-1`.
2. **Cross-Tenant List Scraping**: Signed-in user in `biz-A` tries to `list` `/businesses/biz-B/orders` without belonging to `biz-B`.
3. **Mismatched `businessId` Injection**: Member of `biz-A` creates `/businesses/biz-A/products/p1` with `businessId: "biz-B"`.
4. **Self-Assigned Owner Escalation**: `POS Associate` updates `/businesses/biz-A/members/{theirUid}` changing `role` from `"POS Associate"` to `"Owner"`.
5. **Shadow Ghost Field Write**: Member creates `/businesses/biz-A/coupons/cp1` including an undeclared field `isSuperCoupon: true`.
6. **Unverified Email Write**: Signed-in user with `email_verified == false` attempts to create `/businesses/biz-A`.
7. **Owner Hijack Update**: `Store Manager` updates `/businesses/biz-A` attempting to overwrite `ownerUid` to their own UID.
8. **Fake Timestamp Injection**: Member creates an order with client-forged `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
9. **Audit Log Tampering**: `Owner` or `POS Associate` attempts `update` or `delete` on `/businesses/biz-A/auditLogs/log-1`.
10. **Invite Code Enumeration (`list`)**: Unaffiliated signed-in user attempts `getDocs(collection(db, 'inviteCodes'))` without owning a business.
11. **Oversized Denial-of-Wallet String**: Member submits a product with a 50,000-char `description` (> 600 limit) or 200-char document ID.
12. **Cross-User PII Read**: Member of `biz-A` attempts to `get` `/users/other-uid`.
