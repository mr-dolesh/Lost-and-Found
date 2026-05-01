# Campus Lost & Found System

A web-based system for managing lost and found items on campus with role-based access control.

## Features

- **Role-based Access**: Admin, Mediator, and Student roles
- **MongoDB Integration**: All data is stored in MongoDB
- **Real-time Updates**: Actions are immediately reflected in the database
- **Item Management**: Report, approve, reject, and track lost/found items

## Prerequisites

- Node.js (v14 or higher)
- MongoDB (running locally on default port 27017)

## Installation

1. Install dependencies:
   ```bash
   npm install
   ```

2. Start MongoDB (if not already running):
   ```bash
   # On Windows with MongoDB installed as service, it should start automatically
   # Or start manually: mongod
   ```

3. Start the server:
   ```bash
   npm start
   ```

4. Initialize sample data (optional):
   ```bash
   # Use PowerShell
   Invoke-WebRequest -Uri "http://localhost:5000/api/init-sample-data" -Method POST -UseBasicParsing
   ```

## Usage

1. Open `index.html` in your browser
2. Select a role (Admin/Mediator/Student)
3. Login with any email address
4. Use the system to manage lost and found items

## API Endpoints

- `GET /api/items` - Get all items
- `POST /api/items` - Create new item
- `PUT /api/items/:id` - Update item
- `DELETE /api/items/:id` - Delete item
- `POST /api/init-sample-data` - Initialize with sample data

## Database Schema

Items are stored in MongoDB with the following fields:
- `status`: 'lost' or 'found'
- `itemStatus`: 'pending', 'active', 'returned', 'mediator_rejected'
- `mediatorStatus`: 'pending', 'approved', 'rejected'
- `name`, `category`, `description`, `location`, `date`
- `contact`, `phone`, `reportedBy`, `rejectionReason`

## Development

For development with auto-restart:
```bash
npm run dev
```