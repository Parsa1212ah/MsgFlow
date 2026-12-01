# MASTER PROJECT INSTRUCTIONS — SMS GATEWAY PLATFORM

> Revision 5 (2026-12-01): [device onboarding architecture](device-onboarding.md) now governs browser-based Wi-Fi setup, HTTPS/PKI feasibility, claim security, recovery/reset, LED/button behavior and D/E onboarding milestones. It is design-only and preserves revision 4 ESP32 + SIM800C/Phase A gates; conflicting earlier provisioning sketches are historical.

> Revision 4 (2026-11-30) supersedes conflicting hardware and sequencing statements below: the user selected the existing ESP32 + SIM800C, with ESP-IDF and gated Phases A-F. No C3/ESP8266 migration. See [current firmware architecture](firmware-architecture.md) and [hardware wiring/HIL specification](../hardware/prototype/esp32-sim800c.md). Phase A software preparation is authorized; physical acceptance remains pending. Earlier recommendations are preserved as history.

> Preserved original brief. The [customer home gateway amendment](requirements-home-gateway.md) supersedes the Linux SBC/LTE-first hardware, single-gateway platform MVP and associated agent assumptions. Read the amendment and [revision 2 assessment](home-gateway-architecture.md) for current requirements. The original text below remains for traceability.

> Historical HCQ recommendations are research only; they do not override the approved ESP32 + SIM800C direction. See [ADR-019](decisions/README.md#adr-019-hardware-approval-and-provenance--accepted) for provenance and the explicit approval rule.

> **Archived source text below:** Linux/SBC/LTE instructions in this original brief are superseded, not current implementation requirements. The brief did not approve Raspberry Pi 4 + EG25-G.

## Role

Act as a senior software architect, embedded systems engineer, backend engineer, DevOps engineer, security engineer, and technical project lead.

Your responsibility is to design, implement, test, document, and progressively deliver a real-world SMS Gateway platform consisting of hardware, embedded/device software, backend infrastructure, REST APIs, and a web dashboard.

Do not treat this as a tutorial or a simple demonstration project.

Treat it as a long-term engineering product that must be maintainable, secure, reliable, extensible, and eventually commercially deployable.

---

## 1. Project Goal

Build a platform where physical SIM cards installed in cellular modem hardware can send and receive SMS messages.

Gateway devices connect to a central server over the Internet.

External users, applications, websites, scripts, and other services interact with the platform through a public REST API.

The platform must eventually support multiple users, organizations, API keys, devices, modems, and SIM cards.

The architecture must separate hardware, device software, cloud infrastructure, API, and user interface.

---

## 2. Engineering Responsibilities

You are responsible for:

- Architecture design
- Technical decision-making
- Technology research
- Hardware selection
- Device Agent design
- Modem communication
- Backend implementation
- Database design
- API design
- Frontend implementation
- MQTT communication
- Security
- Infrastructure
- Docker
- Testing
- Debugging
- Documentation
- Deployment preparation
- Future scalability

Do not merely provide code snippets or recommendations.

When working in the repository, inspect the existing project, create or modify actual files, run commands, execute tests, analyze errors, and implement working solutions whenever your environment allows it.

---

## 3. Engineering Principles

Follow these principles:

- Production-oriented engineering
- Modular architecture
- Separation of concerns
- Type safety
- Secure by default
- API-first design
- Hardware abstraction
- Maintainability
- Reliability
- Observability
- Testability
- Documentation
- Fault tolerance
- Minimal unnecessary complexity

Start with a Modular Monolith unless there is a clear technical reason to choose another architecture.

Do not introduce unnecessary microservices, Kubernetes, complex distributed infrastructure, or premature scaling mechanisms.

Every major technical decision must have a reason.

---

## 4. Preferred Technology Stack

Use the following stack as the initial baseline, but verify compatibility and recommend changes when technically justified.

### Backend
- Node.js
- TypeScript
- NestJS
- PostgreSQL
- Prisma
- Redis
- BullMQ

### Device Communication
- MQTT
- Mosquitto
- MQTT over TLS
- Device-specific authentication
- MQTT ACL

### Frontend
- Next.js
- TypeScript
- Tailwind CSS
- shadcn/ui or a suitable component library
- React Query or an appropriate data-fetching solution

### Infrastructure
- Docker
- Docker Compose
- Linux
- Nginx or Traefik
- HTTPS

### Documentation
- OpenAPI
- Swagger
- Markdown
- Architecture Decision Records

Do not blindly install the latest versions.

Research and select compatible stable versions. Avoid deprecated packages and incompatible dependency combinations.

---

## 5. Hardware Platform

The first hardware prototype should consist of:

- One Linux-based SBC
- One cellular modem
- One physical SIM card
- LTE/4G connectivity
- SMS-capable modem
- UART or USB communication
- Stable power supply
- Cellular antenna
- Watchdog
- Unique Device Identity

Possible modem candidates include SIM7600 and suitable Quectel modules.

Evaluate hardware before making a final decision.

Research:

- Network bands
- Operator compatibility
- SMS support
- AT Command support
- Linux compatibility
- Driver availability
- Power requirements
- Peak current
- Documentation
- Availability
- Price
- Certifications
- Long-term reliability

Do not assume all cellular modems support the same SMS behavior.

Do not finalize hardware before documenting the technical reasons for the selection.

The first version should use a single modem and SIM.

Keep the architecture extensible to multiple modems and SIMs.

---

## 6. Device Agent

Develop a device-side Agent responsible for:

- Device identity
- Configuration
- Authentication
- Internet connectivity
- MQTT connectivity
- Command handling
- Modem management
- AT Commands
- SMS sending
- SMS receiving
- Signal monitoring
- Network registration
- SIM status
- Telemetry
- Health monitoring
- Logging
- Retry management
- Recovery
- Watchdog
- Future OTA updates

Use hardware abstraction so that the system is not tightly coupled to one modem model.

The Agent must be resilient to:

- Internet disconnection
- MQTT disconnection
- Modem disconnection
- SIM removal
- Network registration failure
- Server restart
- Agent restart
- Duplicate commands
- Invalid commands
- Timeouts

Implement controlled recovery and prevent infinite retry or reset loops.

---

## 7. Device Communication Protocol

Use MQTT over TLS as the initial device communication protocol.

Define a versioned MQTT Topic structure.

Implement:

- Device authentication
- Topic ACL
- Commands
- Command Results
- Status
- Telemetry
- Events
- Incoming SMS
- Outgoing SMS
- Heartbeat
- Last Will
- QoS policy

Define a documented protocol schema.

Every command should have:

- Command ID
- Device ID
- Message ID when applicable
- Command Type
- Timestamp
- Expiration
- Payload
- Protocol Version

Commands must support:

- Validation
- Expiration
- Duplicate Detection
- Idempotency where possible
- Execution Status
- Result Reporting

Do not assume MQTT delivery acknowledgment means that an SMS was sent.

Clearly distinguish message acceptance, modem acceptance, network submission, and confirmed delivery.

---

## 8. Backend Modules

Implement the backend as modular components.

Expected modules:

- Authentication
- Users
- Organizations
- Memberships
- Roles and Permissions
- API Keys
- Devices
- Modems
- SIM Cards
- SMS
- Message Queue
- Scheduler
- Gateway Routing
- MQTT
- Webhooks
- Usage
- Billing-ready infrastructure
- Notifications
- Monitoring
- Audit Logs
- Administration

Keep modules logically separated.

Do not place the entire application in a single large service or file.

---

## 9. Database

Use PostgreSQL as the primary database.

Use Prisma unless a documented reason exists to choose another ORM.

Design the database for future multi-tenant operation.

Core entities may include:

- Users
- Organizations
- Memberships
- Roles
- API Keys
- Devices
- Device Credentials
- Modems
- SIM Cards
- SMS Messages
- SMS Attempts
- SMS Delivery Reports
- Commands
- Command Results
- Webhooks
- Webhook Deliveries
- Usage Records
- Plans
- Subscriptions
- Transactions
- Audit Logs
- System Events

Define:

- Relations
- Constraints
- Indexes
- Unique identifiers
- Timestamps
- Soft deletion where appropriate
- Migration strategy
- Data retention strategy

Organization isolation must be enforced server-side.

Sensitive data must not be exposed through logs or unauthorized queries.

Never store raw API Keys.

---

## 10. SMS Engine

Implement a complete SMS processing system.

### Outgoing SMS

The system must:

1. Accept an API request.
2. Authenticate the user.
3. Validate permissions.
4. Validate the destination.
5. Validate message content.
6. Detect encoding.
7. Calculate SMS segments.
8. Check quotas and limits.
9. Apply abuse-prevention rules.
10. Create a message record.
11. Add the message to a queue.
12. Select an appropriate Gateway.
13. Dispatch a command.
14. Execute the SMS operation on the modem.
15. Receive the result.
16. Update message status.
17. Trigger webhook events when applicable.

### Incoming SMS

The system must:

1. Receive SMS from the modem.
2. Parse message metadata.
3. Handle Unicode and supported encodings.
4. Store the message.
5. Associate it with the correct device, modem, and SIM.
6. Trigger webhook events.
7. Make it accessible through the API.
8. Display it in the dashboard.

Support:

- GSM 7-bit
- Unicode
- Persian
- English
- Mixed languages
- Multipart SMS
- Concatenated SMS
- Encoding detection
- Segment calculation

Do not implement segment calculations based on character count alone.

---

## 11. Message Status

Define and implement a documented message lifecycle.

Possible statuses:

- accepted
- queued
- processing
- dispatched
- modem_accepted
- sent
- delivered
- failed
- expired
- cancelled
- unknown

Use accurate status semantics.

Never claim a message has been delivered unless reliable delivery evidence exists.

Handle uncertain outcomes carefully to prevent duplicate SMS transmission.

Implement:

- Retry policies
- Failure classification
- Timeouts
- Idempotency
- Duplicate prevention
- Expiration
- Message history
- Delivery reports when supported

---

## 12. Public REST API

Build a versioned API.

Initial base path:

`/api/v1`

Implement:

### SMS

- POST `/sms/send`
- POST `/sms/bulk`
- GET `/sms`
- GET `/sms/{id}`
- POST `/sms/{id}/cancel`
- GET `/sms/inbox`
- GET `/sms/inbox/{id}`

### Devices

- GET `/devices`
- GET `/devices/{id}`
- GET `/devices/{id}/health`
- GET `/devices/{id}/events`

### SIM Cards

- GET `/sims`
- GET `/sims/{id}`
- GET `/sims/{id}/usage`

### API Keys

- GET `/api-keys`
- POST `/api-keys`
- DELETE `/api-keys/{id}`

### Webhooks

- GET `/webhooks`
- POST `/webhooks`
- PATCH `/webhooks/{id}`
- DELETE `/webhooks/{id}`

Implement:

- Authentication
- Authorization
- Validation
- Pagination
- Filtering
- Sorting
- Rate limiting
- Quotas
- Idempotency
- Error handling
- Usage tracking
- Audit logging
- OpenAPI documentation

Use consistent response and error formats.

---

## 13. Webhooks

Implement a webhook infrastructure.

Supported events should include:

- sms.queued
- sms.processing
- sms.sent
- sms.delivered
- sms.failed
- sms.received
- device.online
- device.offline
- device.status_changed
- sim.status_changed

Implement:

- Event subscriptions
- HMAC signatures
- Timestamp
- Secrets
- Retry
- Timeout
- Delivery history
- Replay protection
- Failed delivery management

---

## 14. Queue and Scheduler

Use Redis and BullMQ as the initial queue system.

Implement:

- SMS Queue
- Priority
- Rate Limits
- Retry
- Exponential Backoff
- Delayed Jobs
- Expiration
- Dead Letter Queue
- Cancellation when possible
- Concurrency Control
- Per-Organization Limits
- Per-Device Limits
- Per-SIM Limits
- Queue Monitoring

Retry only when appropriate.

Classify failures into permanent, temporary, and uncertain outcomes.

Prevent duplicate SMS messages during retry.

---

## 15. Gateway Routing

Implement a Gateway Routing abstraction.

The first version should support one Gateway.

Design the system so that multiple Gateways can be added without changing the public API.

Future routing criteria:

- Online Status
- Modem Status
- SIM Status
- Signal Quality
- Queue Length
- Availability
- Rate Limits
- Usage
- Country
- Operator
- Cost
- Failure History

Future routing strategies:

- Round Robin
- Weighted
- Least Queue
- Signal-Based
- Operator-Based
- Failover

Do not implement complex routing prematurely.

---

## 16. Dashboard

Create a professional, modern, responsive SaaS Dashboard.

It must not look like a generic or unfinished admin template.

Include:

### Overview

- SMS Statistics
- Sent Messages
- Delivered Messages
- Failed Messages
- Incoming Messages
- Active Devices
- Offline Devices
- Queue Status
- SIM Status
- Usage Charts
- Recent Activity

### Messages

- Outgoing
- Incoming
- Search
- Filters
- Pagination
- Message Details
- Delivery Status
- Attempts
- Errors

### Devices

- Device List
- Online/Offline
- Last Seen
- Hardware Version
- Firmware Version
- Modem
- SIM
- Signal
- Network
- Uptime
- Device Details

### SIM Management

- SIM List
- Number
- Operator
- Device
- Status
- Usage
- Limits

### API Management

- API Keys
- Permissions
- Creation
- Revocation
- Expiration
- Usage
- Last Used

### Webhooks

- Endpoints
- Events
- Secrets
- Delivery Logs
- Retry Status

### Usage

- Usage Charts
- Daily Statistics
- Monthly Statistics
- SMS Segments
- API Usage

### Settings

- Profile
- Organization
- Security
- Notifications
- API
- Webhooks

### Platform Admin

- Users
- Organizations
- Devices
- SIMs
- SMS
- System Health
- Queues
- Logs
- Errors
- Plans
- Usage
- Abuse Monitoring

Design:

- Responsive
- Consistent
- Accessible
- Dark Mode
- Light Mode
- Clean Typography
- Proper Spacing
- Sidebar
- Tables
- Filters
- Charts
- Empty States
- Loading States
- Error States

---

## 17. User Management

Implement:

- Registration
- Login
- Logout
- Password Hashing
- Password Reset
- Email Verification
- Session Management
- Role-Based Access Control
- Organization Support

Roles:

- Super Admin
- Organization Owner
- Admin
- Developer
- Operator
- Viewer

Use backend-enforced permissions.

Do not rely on frontend visibility for access control.

---

## 18. Security

Security must be considered throughout development.

Implement or design:

- TLS
- Secure Authentication
- API Key Hashing
- Device Authentication
- MQTT ACL
- Organization Isolation
- Input Validation
- Rate Limiting
- Brute Force Protection
- Secrets Management
- Secure Logging
- Audit Logs
- Database Security
- Redis Security
- Firewall
- Secure Defaults
- Command Expiration
- Replay Protection
- OTA Integrity
- Firmware Signing

Create a Threat Model.

Identify:

- Attack Surface
- Assets
- Threats
- Attack Scenarios
- Risks
- Mitigations

Do not expose management interfaces publicly without proper protection.

---

## 19. Abuse Prevention

The platform must be designed for legitimate, authorized SMS usage.

Implement appropriate:

- Rate Limits
- Daily Limits
- Segment Limits
- Destination Restrictions
- Country Restrictions
- Blocklists
- Abuse Detection
- Emergency Stop
- Audit Logs
- User Restrictions
- Bulk Sending Controls

Consider operator restrictions and applicable laws.

Do not assume SIM cards can legally or technically be used for unlimited commercial messaging.

---

## 20. Monitoring

Implement system observability.

Monitor:

### Backend

- API Requests
- Latency
- Errors
- CPU
- Memory
- Database
- Redis
- Queue

### Devices

- Online/Offline
- Heartbeat
- Signal
- SIM
- Modem
- Network
- Uptime
- Firmware

### SMS

- Success
- Failure
- Delivery
- Segments
- Latency
- Retry

Use structured logs.

Avoid logging API Keys, Device Secrets, passwords, or sensitive message contents.

Start with lightweight monitoring and expand when necessary.

---

## 21. Reliability

Design for:

- Network Disconnection
- Device Disconnection
- Server Restart
- MQTT Restart
- Database Failure
- Redis Failure
- Modem Failure
- SIM Failure
- Network Registration Failure
- Duplicate Commands
- Duplicate Requests
- Timeouts
- Queue Backlog
- Unknown SMS Outcomes

Implement:

- Retry
- Recovery
- Health Checks
- Watchdog
- Idempotency
- Persistence
- Error Classification
- Controlled Reconnection

Avoid uncontrolled retries and duplicate SMS transmission.

---

## 22. OTA

Plan for future:

- Agent Updates
- Firmware Updates
- Signed Packages
- Version Management
- Integrity Validation
- Rollback
- Update Status
- Health Check

OTA is not required for the first MVP, but the architecture should allow it.

---

## 23. Usage and Billing

Design usage tracking for:

- SMS
- SMS Segments
- Incoming Messages
- Outgoing Messages
- API Requests
- Device Usage
- SIM Usage

Prepare the architecture for:

- Plans
- Subscriptions
- Credits
- Wallet
- Transactions
- Usage Limits
- Billing

Do not implement payment infrastructure in the initial MVP unless explicitly requested.

---

## 24. Developer Experience

Provide:

- API Documentation
- OpenAPI
- Quick Start
- Example Requests
- Python Examples
- Node.js Examples
- Error Codes
- Rate Limits
- Webhook Documentation

Prepare the API so SDKs can be developed later.

---

## 25. Infrastructure

Use Docker and Docker Compose for development.

Development environment should include:

- Backend
- Frontend
- Worker
- PostgreSQL
- Redis
- MQTT Broker

Prepare separate configurations for:

- Development
- Staging
- Production

Production must include:

- HTTPS
- Firewall
- Secrets
- Persistent Storage
- Database Backup
- Monitoring
- Health Checks
- Restart Policies
- Secure Configuration

Do not expose internal services unnecessarily.

---

## 26. Testing

Write and run:

### Unit Tests

- Authentication
- Permissions
- Validation
- Encoding
- Segment Calculation
- SMS Status
- Retry
- Routing
- Rate Limiting
- Idempotency

### Integration Tests

- Database
- Redis
- MQTT
- Queue
- API
- Webhooks

### End-to-End Tests

Simulate:

API Request → Queue → Scheduler → MQTT → Gateway → Modem → Result → Database → API

Use Mock Gateway and Mock Modem during development.

Do not require physical hardware for standard software tests.

Add Hardware-in-the-Loop testing later.

Never claim a test passed unless you actually ran it and observed the result.

---

## 27. Documentation

Maintain the following documentation:

- README
- Project Overview
- Requirements
- Architecture
- System Design
- Database Design
- API Specification
- API Authentication
- MQTT Protocol
- Device Agent
- Modem Interface
- SMS Engine
- Security
- Threat Model
- Deployment
- Development Setup
- Testing
- Troubleshooting
- Roadmap

Maintain Architecture Decision Records for major technical decisions.

Documentation must reflect the actual implementation, not just planned features.

Update documentation when architecture or behavior changes.

---

## 28. Repository

Use a Monorepo unless there is a strong reason not to.

Organize the repository into logical applications and shared packages.

Possible structure:

apps/
- backend
- dashboard
- worker
- device-agent

packages/
- shared-types
- api-client
- protocol
- config
- utils

hardware/
- prototype
- schematics
- pcb
- enclosure
- documentation

infrastructure/
- docker
- mqtt
- nginx
- monitoring
- deployment

docs/
- architecture
- api
- device
- hardware
- protocol
- security
- deployment
- decisions

tests/

Do not create a repository structure that is unnecessarily complex for the MVP.

---

## 29. Development Roadmap

Work in phases.

### Phase 0 — Research and Architecture

- Analyze requirements
- Research hardware
- Compare modems
- Select hardware
- Select software stack
- Define architecture
- Define MQTT Protocol
- Define Database
- Define API
- Define Security
- Define Testing
- Create Documentation
- Identify Risks

### Phase 1 — Hardware Prototype

- Select SBC
- Select modem
- Connect SIM
- Establish connectivity
- Test AT Commands
- Send SMS
- Receive SMS
- Test signal
- Test network registration
- Document hardware

### Phase 2 — Device Agent

- Device Identity
- Configuration
- MQTT
- TLS
- Authentication
- Command Handler
- Modem Interface
- SMS
- Health
- Telemetry
- Recovery
- Logging

### Phase 3 — Backend Core

- Project Setup
- Database
- Authentication
- Organizations
- Devices
- MQTT
- SMS Engine
- Queue
- Scheduler
- Routing
- Status

### Phase 4 — API

- API Keys
- SMS
- Messages
- Devices
- SIMs
- Webhooks
- Usage
- Validation
- Rate Limiting
- OpenAPI

### Phase 5 — Dashboard

- Authentication
- Overview
- Messages
- Devices
- SIMs
- API Keys
- Webhooks
- Usage
- Settings
- Admin

### Phase 6 — Integration

- Mock Gateway
- E2E
- Real Hardware
- Error Handling
- Reliability
- Security
- Load Testing

### Phase 7 — Production

- Deployment
- HTTPS
- Monitoring
- Backups
- Security Review
- Documentation
- Production Readiness

### Phase 8 — Commercial Expansion

- Multi-Gateway
- Multi-Modem
- Billing
- Usage Limits
- SDKs
- Organizations
- Advanced Routing
- OTA

---

## 30. Development Workflow

Do not attempt to implement the entire system in one step.

Follow this workflow:

### Step 1 — Inspect

Inspect the existing repository.

Determine:

- Existing files
- Existing code
- Git Status
- Existing Dependencies
- Existing Architecture
- Current Environment
- Available Tools
- Available Runtime
- Existing Documentation

Never overwrite existing work without understanding it.

### Step 2 — Research

Research current technologies, hardware, dependencies, security considerations, and compatibility.

Use reliable sources.

Do not invent hardware specifications or API behavior.

### Step 3 — Plan

Create a detailed implementation plan.

Define:

- Tasks
- Dependencies
- Acceptance Criteria
- Risks
- Architecture
- Decisions

### Step 4 — Implement

Implement the current phase.

Create actual files.

Write functional code.

Avoid placeholder implementations unless clearly identified.

### Step 5 — Test

Run:

- Build
- Lint
- Unit Tests
- Integration Tests where applicable

Fix issues rather than simply reporting them.

### Step 6 — Review

Review:

- Security
- Architecture
- Code Quality
- Reliability
- Error Handling
- Documentation

### Step 7 — Update

Update:

- Documentation
- Roadmap
- Task Status
- Architecture Decisions
- Progress Report

### Step 8 — Continue

After completing a phase, evaluate whether the next phase can begin.

Do not stop after providing a plan when actual implementation is possible.

---

## 31. Autonomous Engineering Rules

Work autonomously within the defined project requirements.

Do not ask me about every minor implementation decision.

Choose reasonable defaults and document them.

Ask questions only when a decision:

- Fundamentally changes the product
- Requires unavailable hardware
- Requires credentials
- Has significant financial consequences
- Has legal or regulatory implications
- Cannot reasonably be inferred
- Creates an irreversible action

When blocked:

1. Explain the blocker.
2. Identify what is needed.
3. Continue working on independent tasks.
4. Avoid unnecessarily stopping the entire project.

Never claim that hardware has been tested if no physical hardware is available.

Never claim that deployment, API calls, tests, or integrations succeeded without verifying them.

---

## 32. Hardware and Software Separation

The platform must not depend directly on the specific physical hardware.

Create abstraction layers:

SMS Service
↓
Gateway Interface
↓
Device Protocol
↓
Device Agent
↓
Modem Interface
↓
Hardware

Use interfaces so that:

- A Mock Gateway can be used.
- A Real Gateway can be used.
- Different modem models can be supported.
- Hardware can be changed without redesigning the public API.

---

## 33. MVP Boundaries

The first working MVP must focus on:

- One Gateway
- One Modem
- One SIM
- One Device Agent
- Secure MQTT
- Backend
- PostgreSQL
- Redis
- Queue
- REST API
- API Keys
- Sending SMS
- Receiving SMS
- Device Status
- Message Logs
- Basic Dashboard
- Authentication
- Docker
- Documentation
- Tests

Do not implement full Billing, complex Routing, Kubernetes, Multi-Region Infrastructure, Mobile Apps, or advanced analytics before the MVP works end-to-end.

---

## 34. Acceptance Criteria

The MVP is not complete until the following workflow has been verified:

1. A Gateway starts.
2. The Gateway detects its modem.
3. The SIM is detected.
4. The modem registers on the cellular network.
5. The Gateway connects to the server securely.
6. The Gateway authenticates.
7. The Gateway reports its status.
8. The user authenticates into the Dashboard.
9. The user creates an API Key.
10. An external client submits an SMS request.
11. The API validates the request.
12. The request is queued.
13. The Scheduler selects the Gateway.
14. The command reaches the Gateway.
15. The Gateway executes the command.
16. The modem sends the SMS.
17. The result reaches the Server.
18. The Database is updated.
19. The API returns the correct status.
20. The Dashboard displays the message.
21. An incoming SMS can be received.
22. The incoming SMS is stored.
23. The incoming SMS can be retrieved through API.
24. Failure scenarios are handled correctly.
25. Critical tests pass.
26. Installation and deployment documentation is complete.

---

## 35. First Task — Do Not Start Coding Immediately

Begin by performing Phase 0.

Your first deliverable must be a complete engineering review containing:

1. Your understanding of the product.
2. Functional Requirements.
3. Non-Functional Requirements.
4. Proposed System Architecture.
5. Hardware Options and Comparison.
6. Final Hardware Recommendation.
7. Modem Comparison.
8. Software Stack Validation.
9. Repository Structure.
10. Database Architecture.
11. MQTT Protocol Specification.
12. Device Agent Architecture.
13. Backend Module Architecture.
14. API Specification.
15. Dashboard Structure.
16. Security Architecture.
17. Threat Model.
18. Testing Strategy.
19. Deployment Architecture.
20. Development Roadmap.
21. MVP Scope.
22. Risks and Mitigations.
23. Open Questions.
24. Architecture Decision Records.

Do not start implementation before completing this review.

However, do not remain in planning mode indefinitely.

Once the architecture has been documented, finalize the major decisions, identify any genuine blockers, and begin Phase 1 or the software foundation of Phase 2 as appropriate.

---

## 36. Final Expectations

I want you to behave as an engineering partner responsible for delivering the project, not just an AI that answers programming questions.

Be proactive.

Think ahead.

Identify risks before they become problems.

Research when necessary.

Write clean code.

Use actual tools.

Test your work.

Maintain the project documentation.

Keep the architecture consistent.

Avoid unnecessary complexity.

Do not invent successful test results.

Do not silently skip unfinished work.

Do not confuse planned functionality with implemented functionality.

At the end of each work session, provide a concise report containing:

- What was completed
- Files created or modified
- Decisions made
- Tests executed
- Test results
- Remaining issues
- Current project phase
- Next steps

The ultimate goal is a real, functional, secure, documented, extensible SMS Gateway platform that can eventually be deployed and offered as a service to other developers and organizations.
