const express = require('express');
const fs = require('node:fs');
const path = require('node:path');
const { MongoClient, ObjectId } = require('mongodb');

const app = express();
const port = Number(process.env.PORT) || 3000;
const mongoUri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017';
const databaseName = process.env.MONGODB_DATABASE || 'after_school';
const imagesDirectory = path.resolve(__dirname, 'images');
const frontendDirectory = path.resolve(__dirname, '../after school frontend');

app.use((req, res, next) => {
  const requestTime = new Date().toISOString();
  console.log(`${requestTime} ${req.method} ${req.originalUrl}`);
  next();
});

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
app.use(express.static(frontendDirectory));

app.get('/images/:file', (req, res, next) => {
  const fileName = req.params.file;

  if (path.basename(fileName) !== fileName) {
    return res.status(400).json({ error: 'Invalid image filename.' });
  }

  const imagePath = path.resolve(imagesDirectory, fileName);

  fs.promises
    .readFile(imagePath)
    .then((image) => {
      res.type(fileName).send(image);
    })
    .catch((error) => {
      if (error.code === 'ENOENT' || error.code === 'ENOTDIR') {
        return res.status(404).json({ error: 'Image not found.' });
      }

      next(error);
    });
});

const api = express.Router();

api.get('/lessons', (req, res, next) => {
  req.app.locals.db
    .collection('lessons')
    .find({})
    .toArray()
    .then((lessons) => res.json(lessons))
    .catch(next);
});

api.post('/orders', (req, res, next) => {
  const { name, phone, lessonIDs, spaces } = req.body;

  if (
    typeof name !== 'string' ||
    typeof phone !== 'string' ||
    !Array.isArray(lessonIDs) ||
    !Array.isArray(spaces)
  ) {
    return res.status(400).json({
      error: 'Order must include name, phone, lessonIDs, and spaces.',
    });
  }

  const order = { name, phone, lessonIDs, spaces, createdAt: new Date() };

  req.app.locals.db
    .collection('orders')
    .insertOne(order)
    .then((result) => res.status(201).json({ insertedId: result.insertedId }))
    .catch(next);
});

api.put('/lessons/:id', (req, res, next) => {
  if (!ObjectId.isValid(req.params.id)) {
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

  req.app.locals.db
    .collection('lessons')
    .updateOne({ _id: new ObjectId(req.params.id) }, { $set: updates })
    .then((result) => {
      if (result.matchedCount === 0) {
        return res.status(404).json({ error: 'Lesson not found.' });
      }

      res.json({ modifiedCount: result.modifiedCount });
    })
    .catch(next);
});

app.use('/api', api);
app.use(api);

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
