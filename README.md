# EventSphere – Event Management & Ticket Booking Platform

EventSphere is a full-stack event management and ticket booking application developed as part of the Incubyte Software Craftsperson Apprenticeship assessment. It allows customers to discover events and book tickets, organizers to create and manage events, and administrators to manage users, approve organizers, and review events.

The application is built using React, TypeScript, Node.js, Express, and MongoDB with Mongoose. It includes role-based access control, secure authentication, ticket inventory management, booking cancellation, and QR-based ticket verification.

## 1. Key Features

### Customer
- Register and log in securely.
- Browse and search published events.
- View event details and ticket availability.
- Book tickets and receive booking confirmation.
- View booking history and booking details.
- Cancel eligible bookings.
- Access QR-based booking tickets.
- Manage personal profile.

### Organizer
- Register as an event organizer.
- Wait for administrator approval.
- Create, edit, and manage events.
- Submit events for administrator review.
- View event bookings and attendee information.
- Scan and verify customer QR tickets.
- Check in attendees and view check-in history.
- Manage organizer profile.

### Administrator
- Access the admin dashboard and analytics.
- Approve or reject organizer registration requests.
- Review, approve, reject, and publish events.
- Manage events and customers.
- View and manage bookings.
- View reports and booking information.
- Manage administrator profile and security settings.

### Booking and Ticket Management
- Reserve available ticket inventory.
- Prevent overselling through MongoDB transactions.
- Restore ticket availability when eligible bookings are cancelled.
- Generate a secure QR ticket for each booking.
- Verify tickets and prevent duplicate check-ins.
- Revoke ticket validity when a booking is cancelled.

## 2. Technology Stack

| Area | Technologies |
|---|---|
| Frontend | React, TypeScript, Vite |
| Styling | HTML5, CSS3, Tailwind CSS |
| Backend | Node.js, Express.js, TypeScript |
| Database | MongoDB, Mongoose |
| Authentication | JWT, bcrypt |
| Validation | Zod |
| Testing | Jest, Supertest, Vitest |
| Version Control | Git, GitHub |

## 3. Project Architecture

The application follows a frontend and backend architecture.

- **Frontend:** Handles user interfaces, navigation, forms, dashboards, event discovery, booking, and ticket verification screens.
- **Backend:** Provides REST APIs, authentication, authorization, event management, booking operations, and QR ticket verification.
- **Database:** MongoDB stores users, events, bookings, ticket inventory, organizer profiles, and other application records.

For more details, see [docs/architecture.md](docs/architecture.md).

## 4. Project Structure

```text
EventSphere/
├── backend/
│   ├── src/
│   │   ├── config/
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── services/
│   │   ├── utils/
│   │   └── validators/
│   ├── test/
│   ├── .env.example
│   └── package.json
│
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── context/
│   │   ├── hooks/
│   │   ├── pages/
│   │   └── services/
│   └── package.json
│
├── docs/
│   └── architecture.md
│
├── prompts/
├── README.md
├── .env.example
└── test-report.txt
```

## 5. Requirements

Before running the project, install:

- Node.js 22 or later
- npm
- MongoDB Community Server or MongoDB Atlas
- Git
- A code editor such as Visual Studio Code

**Important:** A MongoDB replica set is required for multi-document transactions. For local development, configure MongoDB as a single-node replica set. MongoDB Atlas clusters support transactions.

## 6. Backend Setup

### Step 1: Clone the repository

```bash
git clone https://github.com/gmegha23/EventSphere.git
cd EventSphere
```

### Step 2: Install backend dependencies

```bash
cd backend
npm install
```

### Step 3: Configure environment variables

Create a `.env` file inside the backend directory.

```powershell
Copy-Item .env.example .env
```

Configure the required values in `backend/.env`:

```env
MONGODB_URI=mongodb://127.0.0.1:27017/eventsphere?replicaSet=eventsphere-rs

JWT_SECRET=your_secure_random_secret_at_least_32_characters
QR_TICKET_ENCRYPTION_KEY=your_different_secure_random_key_at_least_32_characters

JWT_ACCESS_TTL=15m
REFRESH_TOKEN_DAYS=30
PASSWORD_RESET_TOKEN_MINUTES=30
BCRYPT_ROUNDS=12

PORT=3000
NODE_ENV=development

FRONTEND_URL=http://localhost:5173
CORS_ORIGINS=http://localhost:5173

ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=your_secure_admin_password
ADMIN_NAME=EventSphere Admin
```

Set the remaining optional email configuration variables if password reset email functionality is required.

**Security:** Use different, securely generated secrets for JWT and QR ticket encryption. Never commit actual credentials or `.env` files to GitHub.

### Step 4: Start MongoDB

For local MongoDB development, configure a replica set named `eventsphere-rs`.

Add the following to your MongoDB configuration:

```yaml
replication:
  replSetName: eventsphere-rs
```

Restart MongoDB and initialize the replica set once:

```javascript
rs.initiate()
```

### Step 5: Initialize the database

Run the required database commands from the backend directory:

```bash
npm run db:check
npm run db:indexes
npm run db:seed
npm run db:admin
```

The admin seed command uses the configured administrator credentials.

### Step 6: Start the backend server

```bash
npm run dev
```

The backend runs on:

```text
http://localhost:3000
```

## 7. Frontend Setup

Open a new terminal from the project root.

### Step 1: Navigate to frontend

```bash
cd frontend
```

### Step 2: Install dependencies

```bash
npm install
```

### Step 3: Start the frontend

```bash
npm run dev
```

The frontend runs on:

```text
http://localhost:5173
```

Open the URL in your browser to access EventSphere.

## 8. Application Screenshots

Screenshots of the actual running application should be added here.

Create a folder named `screenshots/` in the project root and save your application screenshots inside it.

Suggested screenshots:

| Screenshot | Description |
|---|---|
| `homepage.png` | EventSphere homepage |
| `customer_dashboard.png` | Customer dashboard |
| `organizer_dashboard.png` | Organizer dashboard |
| `admin_dashboard.png` | Administrator dashboard |

After adding the screenshots, display them using Markdown:

Use screenshots captured from the actual application, not sample mockups.

## 9. Testing and Verification

Testing was performed using Jest, Supertest, and Vitest.

The latest recorded verification results are:

| Test / Check | Result |
|---|---|
| Backend Jest tests | 14 suites, 83 tests passed |
| Backend npm test | 15 tests passed |
| Frontend Vitest | 29 test files, 175 tests passed |
| Backend TypeScript compilation | Passed |
| Frontend TypeScript compilation | Passed |
| Frontend production build | Passed |

### Run Backend Tests

From the backend directory:

```bash
npm test
npx tsc --noEmit
```

### Run Frontend Tests

From the frontend directory:

```bash
npm test
npm run build
```

### Test Report

The detailed test report is available in:

[test-report.txt](test-report.txt)

**Note:** The results above represent the latest recorded test runs. Camera-based QR scanning should also be manually tested in a supported browser with camera permission enabled. The physical camera workflow has not been fully verified.

## 10. Important Implementation Notes

- Booking inventory updates use MongoDB transactions to help prevent overselling.
- Booking cancellation restores eligible ticket inventory.
- QR ticket verification uses secure tokens and prevents repeated check-ins.
- Cancelled tickets cannot be used for check-in.
- Checked-in bookings cannot be cancelled.
- Revenue reporting represents confirmed booking amounts, not necessarily settled payments or profit.
- A real payment gateway and payment settlement integration are not implemented.
- Existing bookings without QR tickets do not automatically receive one.
- Camera-based scanning requires browser camera permission and a secure context such as localhost or HTTPS.

## 11. My AI Usage

I used AI tools as assistants during the development of EventSphere.

**Tools Used:**
- ChatGPT
- OpenAI Codex

**How I Used AI:**

I used ChatGPT to understand technical concepts, discuss application architecture, troubleshoot development errors, improve implementation ideas, and prepare project documentation. I used Codex to assist with code implementation, backend and frontend development, database integration, debugging, and test-related tasks.

I reviewed the generated suggestions, worked with the code, tested implemented features, and made changes based on the application's requirements.

**My Reflection:**

AI tools helped me save development time and understand unfamiliar technical problems. They were useful for debugging and exploring different implementation approaches. At the same time, I learned that AI-generated code should not be accepted without understanding and testing it. This project helped me improve my problem-solving skills and gain practical experience in full-stack application development.

## 12. AI Conversation History

The `prompts/` directory contains the AI conversation history used during this assessment.

The original exported conversation files or public share links should be included without summarizing, editing, or converting them.

Every AI session used for this assessment should be included. If an AI tool does not support exporting conversation history, include a complete copy of the conversation in a text file and clearly identify the tool.

Credentials, personal information, and local file paths may be redacted where necessary.

## 13. Future Improvements

- Integrate a real payment gateway.
- Improve application performance and scalability.
- Add more end-to-end testing.
- Perform load testing for high-volume ticket bookings.
- Improve monitoring and error logging.
- Complete manual testing of camera-based QR scanning.

## 14. GitHub Repository

**Project Repository:**  
https://github.com/gmegha23/EventSphere

## Demo Video

[Watch EventSphere Demo](https://drive.google.com/file/d/1GFhBGiLbDnr_wj9mqqUZqCXNTIYLNHBX/view?usp=sharing)

---

**EventSphere – Event Management & Ticket Booking Platform**