# Pisces Shop — User Guide

For staff and managers. You only see the pages your role allows. Vietnamese version: [HUONG_DAN_SU_DUNG.md](../HUONG_DAN_SU_DUNG.md). Installation: [README](../README.md).

1. [Accounts](#1-accounts)
2. [A day at work](#2-a-day-at-work)
3. [Orders and tables](#3-orders-and-tables)
4. [Kitchen display](#4-kitchen-display)
5. [Cashier shift](#5-cashier-shift)
6. [Menu](#6-menu)
7. [Inventory and suppliers](#7-inventory-and-suppliers)
8. [Recipes](#8-recipes)
9. [Payroll](#9-payroll)
10. [SOP](#10-sop)
11. [Dashboard and financials](#11-dashboard-and-financials)
12. [Users and roles](#12-users-and-roles)
13. [Public landing page](#13-public-landing-page)
14. [Troubleshooting](#14-troubleshooting)

---

## 1. Accounts

**Register** on the sign-in page, then wait for an administrator to approve the account. After signing in you land on the first page you may see. Change the language at the bottom of the sidebar.

### Forgotten password

The system sends no email.

1. Ask an administrator for an **8-character code**. It works once, for 30 minutes.
2. On the sign-in page, choose the forgotten password link.
3. Enter your email, the code and a new password (at least 8 characters).

After several wrong attempts you have to wait a few minutes.

---

## 2. A day at work

**Waiter**

1. **Cashier shift** → **Open shift**. Payments need an open shift.
2. **Orders** → **New Order** when guests arrive.
3. Mark the order or single dishes as delivered.
4. Click the table → **Pay Bill**.
5. Click the table → **Done Clearing**.
6. **Close shift**, then add your hours in **Payroll**.

**Kitchen:** open **Kitchen Display**, press **Start**, then **Done**.

**Manager:** approve hours, update the menu, receive stock, check revenue, confirm salaries.

---

## 3. Orders and tables

**Orders** has two modes: **Dine-in** (floor plan) and **Takeaway** (list).

| Color | Table status |
|---|---|
| Green | **Available** |
| Yellow | **Occupied**, with orders, dishes and time |
| Orange | **Needs Clearing**, already paid |
| Gray | **Closed** |

### New order

1. Click **New Order** and pick a table (dine-in only).
2. Add dishes with **+** and **−**. The **Selected** tab lists what you picked.
3. Optional: **Ingredients** under a dish changes its amounts. You can also add a discount or a note.
4. Click **Place Order**. Stock is taken at this moment.

For takeaway, **Save order** collects the money later and **Pay now** collects it at once.

### Payment

1. Click **Pay Bill** on the table, or **Pay** on a takeaway order.
2. Check the bill and add a discount if needed. Discounts are saved and lower the revenue.
3. Choose **Cash**, **Bank transfer** or **Mixed**. For mixed, enter the cash part.
4. **Number of people** shows each person's share.
5. Print if needed, then **Confirm Payment**.

If someone changes the order while the bill is open, the old total is refused. Check the new total and confirm again.

### Changes, cancellations and refunds

| To | Use | Who |
|---|---|---|
| Change an unpaid order | **Edit** | Anyone who can edit orders |
| Cancel an unpaid order | **Cancel order**; ingredients return to stock | Anyone who can edit orders |
| Change a paid order | **Edit** | Superadmin |
| Cancel a paid order | **Cancel & refund** | Superadmin |
| Delete a cancelled order | **Delete Order**, only if it never took money | Anyone who can edit orders |

A **refund** adds a negative entry to the open shift and lowers today's revenue. The original payment stays in the history. Clear **Restore stock** if the food was already made.

### Tables

**Manage tables** adds, renames, sorts, closes or deletes tables. A table that ever had an order can only be closed.

---

## 4. Kitchen display

Shows every unfinished order, including those from earlier days, and refreshes every 10 seconds.

- **Start** accepts an order.
- Tap a dish to serve only that dish once the order is in progress.
- **Done** finishes the order and counts the remaining dishes as served.
- **Priority** marks the quickest dish left, based on the prep time in its recipe.

---

## 5. Cashier shift

1. **Open shift**: enter the cash in the drawer and the account balance.
2. During the shift the page shows sales, refunds and the **Expected on hand** amounts.
3. **Close shift**: count the money, compare, note any difference and confirm.

**Shift history** lists earlier shifts by opening date.

---

## 6. Menu

- **New Category** and **Add Item** are at the top. A dish can have a photo, description, retail price and wholesale price.
- Turn off **Available** when a dish is sold out; there is no need to delete it.
- New prices apply to new orders only.
- A category can be deleted once it is empty.

---

## 7. Inventory and suppliers

**Stock in / out** on an ingredient's row:

- **Stock in** for purchases. Enter the unit price so costs can be calculated.
- **Stock out / waste** for losses. Enter a positive number.

The dialog shows the stock level after the change.

**Stock log** lists movements by day. "Used by order #…" lines are automatic and cannot be deleted; edit or cancel the order instead. Delete a wrong manual entry and add it again.

Click the **low stock** badge to see only what needs buying.

---

## 8. Recipes

Recipes take ingredients from stock on every sale and give each dish a cost. A dish without a recipe uses no stock.

- **Ingredients:** the amount for **one portion**.
- **Add an alternative:** for ingredients that can replace each other. Stock uses the top line first.
- **Steps**, **Properties** (complexity, prep time) and **Cost & Margin**.

---

## 9. Payroll

**Staff**

- **Work Hours** → **Add Shift**: date, regular or overtime, and hours (24 at most).
- **Schedule & leave** → **Request leave**.
- Only **Approved** shifts count toward pay.

**Managers**

1. **Staff**: add profiles with a monthly or hourly salary.
2. **Work Hours**: approve or reject. **Undo approval** reverts a mistake.
3. **Payroll** → **Detail**: check the amounts, add bonuses or deductions, then **Confirm salary**.
4. **Payroll Records** → **Mark as paid** and pick the date. This cannot be undone.

Once a salary is confirmed, that person's adjustments for the month are locked. Later changes to hours do not change the confirmed salary, so approve all hours first.

---

## 10. SOP

- **Daily checklist**: tick finished tasks. It resets every day.
- **Compose SOP** (managers): create groups, choose which roles see them, add tasks and steps.
- **Violation reports**: once a manager accepts a report with a fine, the fine is deducted from that month's salary.

---

## 11. Dashboard and financials

**Dashboard** shows revenue, orders, cancellations, peak hours, top dishes, tables and staff for the days you choose.

**Financials** shows profit by month or year: revenue minus stock purchases, paid salaries and other costs. Save recurring costs such as rent as templates.

Revenue is counted on the **day the money was received**, after discounts and refunds. A "—" in the cost column means the dish has no recipe or an ingredient has no price.

CSV export is available for takeaway orders, inventory and payroll.

---

## 12. Users and roles

- **Pending Approval**: approve or reject new accounts.
- **Staff**: change roles, set retail or wholesale pricing, create password reset codes, deactivate leavers.
- **Roles & Perms**: turn each permission on or off per role.

A reset code is shown only once. Give it to the person directly.

---

## 13. Public landing page

Superadmins edit what guests see before signing in.

- Texts and contacts: edit, then **Save**.
- Photos, videos and the TikTok QR code are saved **as soon as you change them**.
- Guests do not see empty photo or video sections.

---

## 14. Troubleshooting

**Cannot use a new account:** it is waiting for approval.

**Cannot take payments:** open a shift in **Cashier shift**.

**Cannot order a dish that is on the menu:** an ingredient has run out. Add stock or check the recipe.

**Wrong stock level:** open the ingredient's history, then correct it with **Stock in** or **Stock out / waste** and a note.

**Garbled characters in Excel:** use **Data → From Text/CSV** and choose UTF-8.
