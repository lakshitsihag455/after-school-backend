# After-School Lessons: Express.js server

REST API for the after-school lessons app, built with Node.js, Express.js, and the native MongoDB driver. Data is stored in MongoDB Atlas.

## Run it

1. Run `npm install`.
2. Copy `.env.example` to `.env` and add your Atlas connection string.
3. Run `npm run seed` to load the lessons and teachers. This empties the three collections first.
4. Run `npm start`. The server runs on http://localhost:3000.

## Routes

| Method | Route | What it does |
| --- | --- | --- |
| GET | `/lessons` | Returns all lessons |
| GET | `/search?q=term` | Searches topic, location, price and space |
| GET | `/teachers` | Returns all teachers |
| GET | `/teachers/:id/lessons` | Returns one teacher's lessons |
| POST | `/orders` | Saves a new order |
| PUT | `/lessons/:id` | Updates any attribute of a lesson |
| GET | `/enrolment/:lessonid` | Returns the number of spaces bought for a lesson |
| GET | `/images/:file` | Returns a lesson image, or a 404 error message |

## Collections

- `lesson`: `topic`, `location`, `price`, `space`, `image`
- `order`: `name`, `phone`, `lessonIDs`, `spaces`, `createdAt`. `spaces[0]` is the number bought for `lessonIDs[0]`, and so on.
- `teacher`: `firstName`, `lastName`, `lessonIDs`

Import `after-school.postman_collection.json` into Postman to try the routes.
