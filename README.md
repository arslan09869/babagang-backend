# BabaGang - Social Media Backend Platform

A modern, scalable microservices-based social media backend built with **Node.js**, featuring real-time communication, robust authentication, and comprehensive service architecture.

## 📋 Table of Contents

- [Overview](#overview)
- [Project Architecture](#project-architecture)
- [Technology Stack](#technology-stack)
- [Services](#services)
- [Prerequisites](#prerequisites)
- [Installation](#installation)
- [Running the Project](#running-the-project)
- [API Gateway](#api-gateway)
- [Database Setup](#database-setup)
- [Project Structure](#project-structure)
- [Configuration](#configuration)
- [Development](#development)
- [Docker Support](#docker-support)
- [Contributing](#contributing)

## 🎯 Overview

**BabaGang** is a comprehensive social media backend platform designed with microservices architecture principles. It supports user management, real-time chat, post creation and sharing, notifications, media handling, and stories—all communicating through well-defined APIs and message queues.

### Key Features

- 🔐 **Secure Authentication** - JWT-based authentication and authorization
- 💬 **Real-time Chat** - Socket.io powered messaging system
- 📝 **Post Management** - Create, share, and manage posts
- 🔔 **Notifications** - Event-driven notification system using RabbitMQ
- 📸 **Media Services** - Image and media file handling with Cloudinary integration
- 📖 **Stories** - Temporary stories feature similar to popular social platforms
- ⚡ **Redis Caching** - Performance optimization through caching
- 🚀 **API Gateway** - Centralized request routing and load balancing
- 🔄 **Message Queue** - RabbitMQ for asynchronous communication

## 🏗️ Project Architecture

```
┌─────────────────────────────────────────────────────┐
│              API Gateway (Entry Point)              │
└──────────────────┬──────────────────────────────────┘
                   │
        ┌──────────┼──────────┬───────────────┬──────────────┐
        │          │          │               │              │
   ┌────▼────┐┌───▼────┐┌───▼────┐┌───────▼──┐┌──────────▼──┐
   │  User   ││ Post   ││ Chat   ││Notif.    ││  Socket    │
   │Service  ││Service ││Service ││Service   ││  Service   │
   └────┬────┘└───┬────┘└───┬────┘└───────┬──┘└──────────┬──┘
        │         │         │            │               │
        └─────────┼─────────┼────────────┼───────────────┘
                  │         │            │
        ┌─────────▼─────────▼────────────▼────────┐
        │   Shared Services & Utilities           │
        │  • Auth (JWT)  • Common  • DB  • Redis  │
        └─────────┬─────────┬────────────┬────────┘
                  │         │            │
        ┌─────────▼────┬────▼────┬──────▼──┐
        │  PostgreSQL  │  Redis  │RabbitMQ │
        └──────────────┴─────────┴──────────┘
```

## 🛠️ Technology Stack

### Core Technologies

| Layer | Technology |
|-------|-----------|
| **Runtime** | Node.js (ES Modules) |
| **API Framework** | Express.js, Fastify |
| **Real-time Communication** | Socket.io |
| **Authentication** | JWT (jsonwebtoken) |
| **Database** | PostgreSQL 16 |
| **Caching** | Redis 7 |
| **Message Queue** | RabbitMQ 3 Management |
| **Media Storage** | Cloudinary |
| **Security** | Helmet, bcryptjs, CORS |
| **Rate Limiting** | express-rate-limit |
| **Package Manager** | pnpm (with workspaces) |

### Development Tools

- **nodemon** - Auto-restart during development
- **Docker Compose** - Containerized services
- **concurrently** - Run multiple services simultaneously

## 📦 Services

### 1. **API Gateway** (`apps/api-gateway`)
Central entry point for all client requests. Routes requests to appropriate microservices and handles cross-cutting concerns.

- Port: `3000` (default)
- Framework: Express.js
- Responsibilities:
  - Request routing
  - Authentication verification
  - Rate limiting
  - CORS handling

### 2. **User Service** (`apps/user-service`)
Manages user profiles, authentication, and user-related operations.

- Port: `3001` (default)
- Framework: Express.js
- Features:
  - User registration and login
  - Profile management
  - Password hashing with bcryptjs
  - User follow/unfollow functionality
  - JWT token generation

### 3. **Post Service** (`apps/post-service`)
Handles post creation, editing, deletion, and retrieval with metadata.

- Port: `3002` (default)
- Framework: Express or Fastify
- Features:
  - CRUD operations for posts
  - Post metadata and timestamps
  - User post associations
  - Feed generation

### 4. **Chat Service** (`apps/chat-service`)
Real-time messaging system powered by Socket.io.

- Port: `3003` (default)
- Framework: Fastify
- Features:
  - Real-time message exchange via WebSockets
  - Conversation management
  - Message persistence
  - Socket.io Redis adapter for horizontal scaling
  - Presence detection
  - Message history

### 5. **Notification Service** (`apps/notification-service`)
Event-driven notification system consuming messages from RabbitMQ.

- Port: `3004` (default)
- Framework: Fastify
- Features:
  - Event consumers for RabbitMQ
  - Push notifications
  - Email notifications
  - Notification storage and retrieval
  - Real-time notification delivery

### 6. **Media Service** (`apps/media-service`)
Handles media file uploads, processing, and storage.

- Port: `3005` (default)
- Framework: Express or Fastify
- Features:
  - Image upload handling
  - Cloudinary integration
  - File validation
  - Media metadata storage
  - Optimized image delivery

### 7. **Socket Service** (`apps/socket-service`)
Dedicated service for managing real-time Socket.io connections.

- Port: `3006` (default)
- Framework: Fastify
- Features:
  - Socket connection management
  - Event broadcasting
  - Redis adapter for clustering
  - Presence tracking

### 8. **Story Service** (`apps/story-service`)
Manages temporary story content similar to Instagram/WhatsApp stories.

- Port: `3007` (default)
- Framework: Express or Fastify
- Features:
  - Story creation and retrieval
  - Story expiration (24-hour default)
  - User story feeds
  - Story metadata

## 📋 Prerequisites

Before you begin, ensure you have the following installed:

- **Node.js** (v16 or higher)
- **pnpm** (recommended) or npm
- **Docker** and **Docker Compose** (for running databases)
- **Git**

### Installation Commands

```bash
# Install Node.js (if not already installed)
# https://nodejs.org/

# Install pnpm globally
npm install -g pnpm

# Install Docker
# https://www.docker.com/products/docker-desktop
```

## 🚀 Installation

### 1. Clone the Repository

```bash
git clone <repository-url>
cd BabaGang
```

### 2. Install Dependencies

```bash
# Using pnpm (recommended)
pnpm install

# Or using npm
npm install
```

## ▶️ Running the Project

### Step 1: Start Infrastructure Services

The project uses Docker Compose to run PostgreSQL, Redis, and RabbitMQ:

```bash
docker-compose up -d
```

This will start:
- **PostgreSQL** (Port 5432)
- **Redis** (Port 6379)
- **RabbitMQ** (Port 5672, Dashboard on 15672)
- **pgAdmin** (Port 8080) - For PostgreSQL management

### Step 2: Initialize the Database

Apply the SQL schema to set up tables:

```bash
# Connect to PostgreSQL and run schema files
psql -U postgres -d babagang -f schema/schema.sql
psql -U postgres -d babagang -f schema/user.sql
psql -U postgres -d babagang -f schema/post.sql
psql -U postgres -d babagang -f schema/chat.sql
psql -U postgres -d babagang -f schema/notification.sql
psql -U postgres -d babagang -f schema/media.sql
psql -U postgres -d babagang -f schema/story.sql
```

### Step 3: Run All Services

```bash
# Run all services concurrently
pnpm run dev

# Or run individual services:
pnpm run dev:user
pnpm run dev:post
pnpm run dev:chat
pnpm run dev:notification
pnpm run dev:gateway
pnpm run dev:socket
pnpm run dev:story
pnpm run dev:media
```

### Verify Services are Running

Once all services are running, you should see output from each service. Typical port assignments:

| Service | Port | Protocol |
|---------|------|----------|
| API Gateway | 3000 | HTTP/REST |
| User Service | 3001 | HTTP/REST |
| Post Service | 3002 | HTTP/REST |
| Chat Service | 3003 | HTTP/WebSocket |
| Notification Service | 3004 | HTTP/REST |
| Media Service | 3005 | HTTP/REST |
| Socket Service | 3006 | WebSocket |
| Story Service | 3007 | HTTP/REST |

## 🔌 API Gateway

The API Gateway serves as the single entry point for all client requests. It routes incoming requests to the appropriate microservice:

```
Client → API Gateway (Port 3000) → Microservices
```

### Example Request Flow

```
POST /api/users/register → User Service
GET /api/posts → Post Service
POST /api/chat/messages → Chat Service
GET /api/notifications → Notification Service
POST /api/media/upload → Media Service
POST /api/stories → Story Service
```

## 💾 Database Setup

### PostgreSQL Configuration

The project uses PostgreSQL with the following default credentials:

```
Host: localhost
Port: 5432
Username: postgres
Password: postgres
```

### Schema Files

Located in the `schema/` directory:

- `schema.sql` - Core database setup
- `user.sql` - User tables
- `post.sql` - Post-related tables
- `chat.sql` - Message and conversation tables
- `notification.sql` - Notification tables
- `media.sql` - Media metadata tables
- `story.sql` - Stories tables

### Database Management

Access pgAdmin at `http://localhost:8080`:
- **Email:** admin@admin.com
- **Password:** admin

## 📁 Project Structure

```
BabaGang/
├── apps/                          # Microservices
│   ├── api-gateway/               # Request routing and aggregation
│   ├── user-service/              # User management
│   ├── post-service/              # Post CRUD operations
│   ├── chat-service/              # Real-time chat with Socket.io
│   ├── notification-service/      # Event-driven notifications
│   ├── media-service/             # Media handling and Cloudinary
│   ├── socket-service/            # Dedicated WebSocket management
│   └── story-service/             # Temporary stories feature
│
├── packages/                      # Shared utilities and configurations
│   ├── auth/                      # JWT authentication
│   │   ├── jwt.js                 # JWT token generation/verification
│   │   ├── serviceAuth.express.js # Express middleware
│   │   └── serviceAuth.fastify.js # Fastify middleware
│   ├── common/                    # Shared utilities
│   │   ├── api-error.js           # Error handling
│   │   ├── api-response.js        # Response formatting
│   │   ├── error-codes.js         # Error code constants
│   │   └── normalize-error.js     # Error normalization
│   ├── db/                        # Database connections
│   ├── rabbitmq/                  # RabbitMQ integrations
│   └── redis/                     # Redis client configuration
│
├── schema/                        # SQL database schemas
│   ├── schema.sql
│   ├── user.sql
│   ├── post.sql
│   ├── chat.sql
│   ├── notification.sql
│   ├── media.sql
│   └── story.sql
│
├── docker-compose.yml             # Infrastructure setup
├── package.json                   # Root workspace configuration
├── pnpm-lock.yaml                # Dependency lock file
└── README.md                      # This file
```

## ⚙️ Configuration

### Environment Variables

Each service requires a `.env` file in its root directory. Example structure:

**User Service (.env)**
```env
PORT=3001
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/babagang
REDIS_URL=redis://localhost:6379
JWT_SECRET=your_jwt_secret_key
NODE_ENV=development
```

**Chat Service (.env)**
```env
PORT=3003
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/babagang
REDIS_URL=redis://localhost:6379
JWT_SECRET=your_jwt_secret_key
SOCKET_IO_PORT=3003
```

### RabbitMQ Configuration

Access RabbitMQ Dashboard:
- **URL:** http://localhost:15672
- **Username:** admin
- **Password:** admin

### Redis Configuration

```
Host: localhost
Port: 6379
```

## 🔧 Development

### Adding New Dependencies

When adding dependencies to a specific service, use pnpm workspaces:

```bash
# Add to user-service
pnpm add express-validator --filter user-service

# Add to shared auth package
pnpm add jsonwebtoken --filter @packages/auth
```

### Running Tests

```bash
# Run tests for a specific service
pnpm test --filter user-service

# Run all tests
pnpm test
```

### Debugging

Services run with nodemon for automatic restart during development. Add `debugger;` statements and run:

```bash
node --inspect apps/user-service/src/index.js
```

## 🐳 Docker Support

### Build Docker Images

Each service has a Dockerfile for containerization:

```bash
# Build all services
docker-compose build

# Build specific service
docker build -t babagang-user-service apps/user-service/
```

### Run with Docker

```bash
# Start all containers
docker-compose up

# Detached mode
docker-compose up -d

# View logs
docker-compose logs -f

# Stop services
docker-compose down
```

## 📝 API Documentation

Detailed API documentation for each service:

- **User Service** - Authentication, profile management
- **Post Service** - CRUD operations for posts
- **Chat Service** - WebSocket events for messaging
- **Media Service** - File upload and retrieval
- **Notification Service** - Event subscriptions
- **Story Service** - Story creation and retrieval

*API documentation will be available at each service's documentation endpoint.*

## 🤝 Contributing

Contributions are welcome! Please follow these guidelines:

1. Create a feature branch (`git checkout -b feature/AmazingFeature`)
2. Commit your changes (`git commit -m 'Add AmazingFeature'`)
3. Push to the branch (`git push origin feature/AmazingFeature`)
4. Open a Pull Request

## 📄 License

This project is licensed under the ISC License - see the LICENSE file for details.

## 📞 Support & Contact

For questions, issues, or suggestions, please open an issue in the repository or contact the development team.

---

**Built with ❤️ using Node.js microservices architecture**
