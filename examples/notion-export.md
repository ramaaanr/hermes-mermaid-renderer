# Sample Notion Document

This text is not rendered as a diagram.

## Sequence Diagram — Request Consultation

```mermaid
sequenceDiagram
    actor Patient
    participant Web as Patient Portal
    participant API as Backend API
    participant DB as Database

    Patient->>Web: Submit consultation request
    Web->>API: POST /consultations
    API->>DB: Save request
    DB-->>API: Created
    API-->>Web: 201 Created
    Web-->>Patient: Show confirmation
```

## Activity Diagram — Approval

```mermaid
flowchart TD
    A([Start]) --> B[Receive request]
    B --> C{Data complete?}
    C -- No --> D[Return for revision]
    D --> B
    C -- Yes --> E[Approve request]
    E --> F([End])
```

```javascript
// This block must not be rendered.
console.log('not a Mermaid block');
```
