// Fills MongoDB Atlas with the starting data. Run with: npm run seed
// WARNING: this empties the lesson and order collections first.
const { MongoClient } = require('mongodb');

const lessons = [
  { topic: 'Maths', location: 'Hendon', price: 100, space: 5, image: 'maths.svg' },
  { topic: 'English', location: 'Colindale', price: 80, space: 5, image: 'english.svg' },
  { topic: 'Science', location: 'Brent Cross', price: 90, space: 5, image: 'science.svg' },
  { topic: 'Art', location: 'Golders Green', price: 60, space: 5, image: 'art.svg' },
  { topic: 'Music', location: 'Hendon', price: 95, space: 5, image: 'music.svg' },
  { topic: 'Coding', location: 'Mill Hill', price: 120, space: 5, image: 'coding.svg' },
  { topic: 'Football', location: 'Colindale', price: 45, space: 5, image: 'football.svg' },
  { topic: 'Drama', location: 'Finchley', price: 70, space: 5, image: 'drama.svg' },
  { topic: 'Chess', location: 'Golders Green', price: 40, space: 5, image: 'chess.svg' },
  { topic: 'Swimming', location: 'Mill Hill', price: 85, space: 5, image: 'swimming.svg' },
  { topic: 'Dance', location: 'Finchley', price: 65, space: 5, image: 'dance.svg' },
  { topic: 'Cooking', location: 'Brent Cross', price: 75, space: 5, image: 'cooking.svg' },
];

async function seed() {
  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI is not set. Copy .env.example to .env and fill it in.');
  }

  const client = new MongoClient(process.env.MONGODB_URI);

  try {
    await client.connect();
    const db = client.db(process.env.MONGODB_DATABASE || 'after_school');

    await db.collection('lesson').deleteMany({});
    await db.collection('order').deleteMany({});

    await db.collection('lesson').insertMany(lessons);
    console.log(`Inserted ${lessons.length} lessons.`);
  } finally {
    await client.close();
  }
}

seed().catch((error) => {
  console.error('Seeding failed:', error.message);
  process.exitCode = 1;
});
