# Database schema

PostgreSQL 16. Tables are created by Alembic migrations in `backend/alembic/versions`.

## ER diagram

```mermaid
erDiagram
    departments ||--o{ employees : has
    users ||--|| employees : "login for"
    employees ||--o{ employees : "manager of"
    employees ||--o{ checklist_items : has
    employees ||--o{ documents : uploads
    employees ||--o{ attendance : records
    employees ||--o{ exit_requests : has
    employees ||--o{ leave_requests : applies
    users ||--o{ leave_requests : "decided"
    users ||--o{ audit_logs : "did"

    departments {
        int id PK
        string name UK
    }
    users {
        int id PK
        string email UK
        string password_hash "bcrypt"
        string role "admin / hr / employee"
        bool is_active
        bool must_change_password
        int failed_login_attempts
        datetime locked_until
        int token_version
        datetime created_at
    }
    employees {
        int id PK
        string employee_code UK "EMP0001"
        int user_id FK
        string full_name
        string phone
        text address
        int department_id FK
        string designation
        int manager_id FK "self reference"
        date date_of_joining
        string status "onboarding / active / notice_period / exited"
        datetime created_at
        datetime updated_at
    }
    checklist_items {
        int id PK
        int employee_id FK
        string kind "onboarding / exit"
        string title
        int position
        bool is_done
        datetime done_at
        int done_by_id FK
    }
    documents {
        int id PK
        int employee_id FK
        string doc_type "id_proof / offer_letter / other"
        string original_name
        string stored_name "random file name on disk"
        string content_type
        int size_bytes
        int uploaded_by_id FK
        datetime uploaded_at
    }
    attendance {
        int id PK
        int employee_id FK
        date work_date "unique with employee_id"
        datetime check_in
        datetime check_out
        float total_hours
        bool is_corrected
    }
    exit_requests {
        int id PK
        int employee_id FK
        string initiated_by "employee / hr"
        text reason
        date last_working_day
        string status "requested / approved / rejected / completed"
        text hr_note
        int approved_by_id FK
        datetime approved_at
        datetime closed_at
    }
    leave_requests {
        int id PK
        int employee_id FK
        string leave_type "casual / sick / earned"
        date start_date
        date end_date
        int days "working days, weekends not counted"
        text reason
        string status "pending / approved / rejected / cancelled"
        int decided_by_id FK
        datetime decided_at
        text decision_note
        datetime created_at
    }
    audit_logs {
        int id PK
        int actor_id FK "null = system"
        string action
        string entity
        int entity_id
        text details "json"
        datetime created_at
    }
```

## Notes

- **users vs employees**: `users` holds login data, `employees` holds HR data. Split so auth code
  does not need to know about HR fields. Every user (also admin and HR) has an employee row.
- **attendance** has a unique constraint on `(employee_id, work_date)`, so the database itself
  guarantees one check-in per day. Status (present / late / half day / absent) is **not stored**;
  it is calculated when reading, so changing `HALF_DAY_HOURS` applies to old data too.
- **Absent days have no row.** A working day without an attendance row is shown as absent.
- **leave_requests** stores `days` at apply time. Balances are not stored: they are summed from
  approved and pending requests of the year, so they can never drift. Approved leave makes a
  working day without a check-in show as *On leave* instead of *Absent*.
- **checklist_items** is used for both onboarding and exit checklists (`kind` column). Items are
  copied from a template in `backend/app/services/checklists.py` when the checklist is created.
- **Nothing is deleted.** Deactivating sets `users.is_active = false`; exiting sets
  `employees.status = exited`. All history stays.
- **token_version** is increased on logout, password change, deactivation and exit. Refresh tokens
  carry the version they were issued with, so old ones stop working.
