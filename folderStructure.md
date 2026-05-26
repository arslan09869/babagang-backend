# Social Media Backend Structure

```text
social-media-backend/
│
├── node_modules/
│
├── apps/
│   ├── api-gateway/
│   │   ├── src/
│   │   ├── package.json
│   │   └── Dockerfile
│   │
│   ├── user-service/
│   │   ├── src/
│   │   ├── package.json
│   │   └── Dockerfile
│   │
│   ├── post-service/
│   │   ├── src/
│   │   ├── package.json
│   │   └── Dockerfile
│   │
│   ├── chat-service/
│   │   ├── src/
│   │   ├── package.json
│   │   └── Dockerfile
│   │
│   └── notification-service/
│       ├── src/
│       ├── package.json
│       └── Dockerfile
│
├── packages/
│   ├── auth/
│   │   ├── index.js
│   │   ├── jwt.js
│   │   └── package.json
│   │
│   ├── common/
│   │   ├── index.js
│   │   └── package.json
apiError.js
apiResponse.js
│   │
│   ├── db/
│   │   ├── index.js
│   │   └── package.json
│   │
│   ├── redis/
│   │   ├── index.js
│   │   └── package.json
│   │
│   ├── rabbitmq/
│   │   ├── index.js
│   │   └── package.json
│
├── package.json
├── package-lock.json
├── docker-compose.yml
└── .env
```
