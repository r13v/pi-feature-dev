# Billing

This context manages customer accounts, recurring plans, and billing statements.

## Language

**Account**: A paying customer organization that holds subscriptions.
_Avoid_: Tenant, workspace

**Subscription**: An active or canceled recurring plan for a product tier.
_Avoid_: Plan, contract

**Invoice**: A bill issued for one billing cycle of a subscription.
_Avoid_: Statement, receipt

## Relationships

- An **Account** owns one or more **Subscriptions**.
- Each **Subscription** belongs to exactly one **Account**.
- Each **Invoice** belongs to one **Subscription**; a canceled **Subscription** never generates a new **Invoice**.
