# GSA Board Portal plan

*Draft for the Executive Board and website maintainers · December 17, 2026*

## Vision

The GSA backend is a private organizational workspace designed to support institutional knowledge, board member administration, training and leadership continuity.

Its primary purpose is to give each department a durable home for its people, responsibilities, documentation and learning resources, so that knowledge stays accessible when leadership changes.

The first version covers four areas: **people, departments, training and a shared calendar**. Task management, financial follow-up and reporting may be added on top later. They are not part of this version.

The goal is a lasting resource that each new GSA board can inherit, understand and keep developing.

**The test of success:** an incoming officer can sign in, open their department's page, and learn how it operates without piecing it together from conversations with their predecessor.

## The four areas

### People

Who serves on the board, now and in the past.

- Board roster and member profiles
- Positions, and appointments with their own dates and history
- Permissions, kept separate from positions
- Former officers: name, positions and dates stay; access and personal details are removed

How people, positions and departments fit together is defined in [BACKEND_STRUCTURE.md](BACKEND_STRUCTURE.md).

### Departments

One lasting page per department. People change; the page stays.

- **Overview:** purpose, responsibilities and how the department fits into GSA
- **Our team:** current officers and roles
- **Knowledge base:** guides and how-tos
- **Documents:** policies, templates and procedures
- **Training:** learning specific to the department
- **Transitions:** previous officers and handover notes
- **Calendar:** the department's dates and meetings

VPs manage their own department's documentation and resources, and official appointments stay with administrators. Each department folder already has a README with its purpose and responsibilities, which can become the first draft of its page. Administrators can add, rename or archive departments as GSA changes. Each page should read like a living handbook, not an operational dashboard.

### Training

- Onboarding for every new board member
- Modules for each department
- Required reading
- Completion records
- Short quizzes at the end of a module, if the board wants them

### Shared calendar

- Board and department meetings
- Training deadlines
- GSA events and other important dates

## One home for each thing

The portal opens on a home page, and shared material sits in a Resources section used by every department. Each item is kept in one place and shown elsewhere by link.

- **Training:** modules live in the Training section. The home page and department pages show the ones that apply.
- **Constitution:** one file, on the public site. The portal links to it and adds internal procedures.
- **Board transition:** one page in Resources for the yearly handover, with checklists, a timeline, the master binder and handover notes. Each department's notes also show on its own page.
- **Search:** covers Resources, Departments, Team, Calendar and Training, and shows only what the person is allowed to open.
- **Passwords:** never kept in the portal. It records which accounts exist and who holds them.

## In scope and deferred

| In the first version | Deferred |
| --- | --- |
| Individual board accounts | Task management |
| Member profiles | Financial tracking |
| Department membership | Co-sponsorship workflows |
| Officer roles and terms | Initiative management |
| Department documentation | Automated reporting |
| Training modules and quizzes | Performance dashboards |
| Training completion | Approval workflows |
| Shared calendar | Notion, Microsoft 365 and other integrations |

## What the test version has today

| Area | Today | Missing |
| --- | --- | --- |
| People | Photo directory, profiles, roles, departments, import from Notion, list of system access, offboarding steps | Individual logins, terms of service |
| Departments | Only a department name on each person | The department pages |
| Training | Modules and completion records | Department modules and quizzes |
| Shared calendar | A deadlines list, plus a public events feed | A calendar with meetings and department dates |

The test version also has a requests inbox and a monthly reports screen. Both belong to the deferred list, so they would be hidden, not deleted.

## Later phases

These are possibilities, not commitments.

1. **Organizational foundation:** the four areas above
2. **Integrations:** Notion, Microsoft 365 and calendar sync
3. **Operational management:** tasks, initiatives, financial follow-up, event planning and reports
4. **Organizational intelligence and transparency:** trends, impact reporting and suitable public pages

## Ground rules

- **Little personal information.** Store only what the board needs to run. No student ID numbers, health details, financial need or individual student cases.
- **Every page has an owner and a "last reviewed" date,** so old guidance is easy to spot.
- **Nothing real goes in** until each person has their own login and the test records are cleared.
- **Public website content** is still edited in Sanity Studio.

## How we will work

We settle what each area contains, and how board members use it, starting with People and Departments together, then Training and the shared calendar. Significant changes to the portal wait until that structure is agreed. Choices about integrations and automation wait until the four areas are in use.

Setup and technical details are in [BACKEND.md](BACKEND.md).


---

## December 18, 2026 integration update

See [updated project plan](docs/integration/PROJECT_PLAN.md), [changelog](docs/integration/CHANGELOG.md), [migration guide](docs/integration/MIGRATION_GUIDE.md), [deployment guide](docs/integration/DEPLOYMENT_GUIDE.md) and [testing checklist](docs/integration/TESTING_CHECKLIST.md). These supersede older implementation-status claims, but do not replace the underlying vision or approved governance.

## Access control update
- [x] Protected bootstrap super admin and delegated access-control UI.
- [x] Runtime switches for advanced portal, Notion and awards; privacy locks retained.
- [x] Member-specific page/API permissions and audit recording; local migration and permission tests.
- [ ] Apply migration 0018 to production before deploying; test in the live portal with authorized test accounts.
- [ ] Approve and gradually enable individual advanced features.
See [Access Control update](docs/integration/ACCESS_CONTROL_UPDATE.md) for installation, rollout and recovery.

## Organizational access — next release
See [Organizational access control guide](docs/integration/ORGANIZATIONAL_ACCESS_GUIDE.md).
The additional role, department and action/scope policy is opt-in; migration 0019 must
precede code deployment. Preserve existing admin/officer permissions and the protected
bootstrap identity. Validate with synthetic accounts before activation.

## Shared-context event workflow pilot (Dec 20, 2026)

See [AI event swarm and workflow implementation](docs/integration/AI_EVENT_SWARM.md) for migration 0020, shared event revisions, departmental task planning and permission safeguards, the preview-only integration foundation, deployment instructions and remaining phases. Production remains unchanged.

## Advisor & synchronization update — Dec 20, 2026
- [x] Implement Advisor organizational role and Team form option (migration 0021).
- [x] Include public chrome exclusion on /portal; locally verified static export.
- [x] Build bounded sync runner, published CMS revision archive queue, and standalone scheduled Worker.
- [x] Require explicit super-admin approval before creating a public-dataset Sanity draft.
- [ ] Apply migration 0021 and deploy update on main; validate Advisor identity/permissions on live portal.
- [ ] Verify private Notion sources, test one benign event/task and archive scan, enable scheduler after manual test.
- [ ] Full disaster-recovery exports, exact historical revision capture, inbound sync and automatic linked-event updates still require further design/approval.
