const express = require('express');
const path = require('node:path');
const { MongoClient, ObjectId } = require('mongodb');

const app = express();
const port = Number(process.env.PORT) || 3000;
const mongoUri = process.env.MONGODB_URI;
const databaseName = process.env.MONGODB_DATABASE || 'after_school';
const imagesDirectory = path.resolve(__dirname, 'images');

// Logger middleware: prints every request to the server console.
app.use((req, res, next) => {
  const requestTime = new Date().toISOString();
  console.log(`${requestTime} ${req.method} ${req.originalUrl}`);
  next();
});

// CORS middleware: lets the front-end on GitHub Pages call this server.
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }

  next();
});

app.use(express.json());

// Static file middleware: sends the image if it exists in the images folder.
// If it does not exist, express.static calls next() and the 404 handler runs.
app.use('/images', express.static(imagesDirectory));
app.use('/images', (req, res) => {
  res.status(404).json({ error: `Image not found: ${req.path}` });
});

// A MongoDB id is written as 24 hexadecimal characters.
function isValidId(id) {
  return typeof id === 'string' && /^[0-9a-f]{24}$/i.test(id);
}

// Returns all the lessons.
app.get('/lessons', (req, res, next) => {
  req.app.locals.db
    .collection('lesson')
    .find({})
    .toArray()
    .then((lessons) => res.json(lessons))
    .catch(next);
});

// Search: /search?q=a returns lessons with "a" in topic, location, price or space.
app.get('/search', (req, res, next) => {
  const searchTerm = String(req.query.q || '').trim();

  // Put a backslash before special characters so they are treated as plain text.
  const pattern = searchTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  // Price and space are numbers, so $toString converts them to text first.
  const fieldMatches = ['$topic', '$location', '$price', '$space'].map((field) => ({
    $regexMatch: { input: { $toString: field }, regex: pattern, options: 'i' },
  }));

  req.app.locals.db
    .collection('lesson')
    .find({ $expr: { $or: fieldMatches } })
    .toArray()
    .then((lessons) => res.json(lessons))
    .catch(next);
});

// Returns all the teachers.
app.get('/teachers', (req, res, next) => {
  req.app.locals.db
    .collection('teacher')
    .find({})
    .toArray()
    .then((teachers) => res.json(teachers))
    .catch(next);
});

// Returns the lessons taught by one teacher.
app.get('/teachers/:id/lessons', (req, res, next) => {
  if (!isValidId(req.params.id)) {
    return res.status(400).json({ error: 'Invalid teacher ID.' });
  }

  req.app.locals.db
    .collection('teacher')
    .findOne({ _id: new ObjectId(req.params.id) })
    .then((teacher) => {
      if (!teacher) {
        return res.status(404).json({ error: 'Teacher not found.' });
      }

      return req.app.locals.db
        .collection('lesson')
        .find({ _id: { $in: teacher.lessonIDs } })
        .toArray()
        .then((lessons) => res.json(lessons));
    })
    .catch(next);
});

// Saves a new order. lessonIDs and spaces are matching lists:
// spaces[0] is how many spaces were bought for lessonIDs[0], and so on.
app.post('/orders', (req, res, next) => {
  const { name, phone, lessonIDs, spaces } = req.body;

  if (typeof name !== 'string' || !/^[A-Za-z]+( [A-Za-z]+)*$/.test(name)) {
    return res.status(400).json({ error: 'Name must contain letters only.' });
  }

  if (typeof phone !== 'string' || !/^[0-9]+$/.test(phone)) {
    return res.status(400).json({ error: 'Phone must contain numbers only.' });
  }

  if (
    !Array.isArray(lessonIDs) ||
    !Array.isArray(spaces) ||
    lessonIDs.length === 0 ||
    lessonIDs.length !== spaces.length
  ) {
    return res.status(400).json({
      error: 'lessonIDs and spaces must be lists of the same length.',
    });
  }

  if (!lessonIDs.every(isValidId) || new Set(lessonIDs).size !== lessonIDs.length) {
    return res.status(400).json({ error: 'Each lesson ID must be valid and listed once.' });
  }

  if (!spaces.every((space) => Number.isInteger(space) && space > 0)) {
    return res.status(400).json({ error: 'Each number of spaces must be 1 or more.' });
  }

  const order = {
    name,
    phone,
    lessonIDs: lessonIDs.map((id) => new ObjectId(id)),
    spaces,
    createdAt: new Date(),
  };

  // Check that every lesson exists and has enough spaces before saving.
  req.app.locals.db
    .collection('lesson')
    .find({ _id: { $in: order.lessonIDs } })
    .toArray()
    .then((lessons) => {
      const allAvailable = order.lessonIDs.every((id, index) => {
        const lesson = lessons.find((item) => item._id.equals(id));
        return lesson && lesson.space >= spaces[index];
      });

      if (!allAvailable) {
        return res.status(409).json({
          error: 'A lesson in this order does not have enough spaces left.',
        });
      }

      return req.app.locals.db
        .collection('order')
        .insertOne(order)
        .then((result) => res.status(201).json({ insertedId: result.insertedId }));
    })
    .catch(next);
});

// Updates any attribute of one lesson, e.g. { "space": 3 } or { "price": 50 }.
app.put('/lessons/:id', (req, res, next) => {
  if (!isValidId(req.params.id)) {
    return res.status(400).json({ error: 'Invalid lesson ID.' });
  }

  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    return res.status(400).json({ error: 'Request body must be an object.' });
  }

  const updates = { ...req.body };
  delete updates._id;

  if (Object.keys(updates).length === 0) {
    return res.status(400).json({ error: 'Provide at least one field to update.' });
  }

  if (Object.keys(updates).some((field) => field.startsWith('$') || field.includes('.'))) {
    return res.status(400).json({
      error: 'Update field names cannot contain dot or dollar characters.',
    });
  }

  const hasBadNumber = ['price', 'space'].some(
    (field) => field in updates && !(Number.isFinite(updates[field]) && updates[field] >= 0),
  );

  if (hasBadNumber) {
    return res.status(400).json({ error: 'Price and space must be numbers of 0 or more.' });
  }

  req.app.locals.db
    .collection('lesson')
    .updateOne({ _id: new ObjectId(req.params.id) }, { $set: updates })
    .then((result) => {
      if (result.matchedCount === 0) {
        return res.status(404).json({ error: 'Lesson not found.' });
      }

      res.json({ modifiedCount: result.modifiedCount });
    })
    .catch(next);
});

// Returns how many spaces have been bought for one lesson, across all orders.
app.get('/enrolment/:lessonid', (req, res, next) => {
  if (!isValidId(req.params.lessonid)) {
    return res.status(400).json({ error: 'Invalid lesson ID.' });
  }

  const lessonId = new ObjectId(req.params.lessonid);
  const db = req.app.locals.db;

  Promise.all([
    db.collection('lesson').findOne({ _id: lessonId }),
    db.collection('order').find({ lessonIDs: lessonId }).toArray(),
  ])
    .then(([lesson, orders]) => {
      if (!lesson) {
        return res.status(404).json({ error: 'Lesson not found.' });
      }

      const enrolment = orders.reduce((total, order) => {
        const index = order.lessonIDs.findIndex((id) => id.equals(lessonId));
        return total + order.spaces[index];
      }, 0);

      res.json({ lessonID: lessonId, topic: lesson.topic, enrolment });
    })
    .catch(next);
});

// Error handler: any error passed to next(error) ends up here.
app.use((error, req, res, next) => {
  console.error(error);
  if (res.headersSent) {
    return next(error);
  }

  const status = error.status || 500;
  res.status(status).json({
    error: status === 500 ? 'Internal server error.' : error.message,
  });
});

if (!mongoUri) {
  console.error('MONGODB_URI is not set. Copy .env.example to .env and fill it in.');
  process.exit(1);
}

const client = new MongoClient(mongoUri);

client
  .connect()
  .then(() => {
    app.locals.db = client.db(databaseName);
    app.listen(port, () => {
      console.log(`Server listening on http://localhost:${port}`);
    });
  })
  .catch((error) => {
    console.error('Unable to connect to MongoDB:', error);
    process.exitCode = 1;
  });
