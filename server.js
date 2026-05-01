const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const multer = require('multer');
const path = require('path');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static('.'));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, path.join(__dirname, 'uploads'));
  },
  filename: (req, file, cb) => {
    const safeName = file.originalname.replace(/\s+/g, '_');
    cb(null, `${Date.now()}-${safeName}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|gif|pdf/;
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, allowedTypes.test(ext));
  }
});

// MongoDB Connection
mongoose.connect('mongodb://localhost:27017/campus-lost-found')
.then(() => console.log('MongoDB connected'))
.catch(err => console.error('MongoDB connection error:', err));

// Item Schema
const itemSchema = new mongoose.Schema({
  status: { type: String, enum: ['lost', 'found'], required: true },
  itemStatus: {
    type: String,
    enum: ['pending', 'active', 'returned', 'mediator_rejected'],
    default: 'pending'
  },
  mediatorStatus: {
    type: String,
    enum: ['pending', 'approved', 'rejected'],
    default: 'pending'
  },
  name: { type: String, required: true },
  category: {
    type: String,
    enum: ['Electronics', 'Accessories', 'Books', 'Clothing', 'IDs', 'Other'],
    required: true
  },
  description: { type: String, required: true },
  location: { type: String, required: true },
  date: { type: String, required: true },
  contact: { type: String, required: true },
  phone: { type: String },
  reportedBy: { type: String, required: true },
  rejectionReason: { type: String, default: '' },
  proof: { type: String } // URL to proof document/image
}, { timestamps: true });

const Item = mongoose.model('Item', itemSchema);

// User Schema for authentication (optional, for future use)
const userSchema = new mongoose.Schema({
  firstName: { type: String, required: true },
  lastName: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  role: { type: String, enum: ['admin', 'mediator', 'student'], required: true },
  studentId: { type: String }
});

const User = mongoose.model('User', userSchema);

// Registration route
app.post('/api/register', async (req, res) => {
  try {
    const { firstName, lastName, email, password, role, studentId, adminCode, mediatorCode } = req.body;

    if (!firstName || !lastName || !email || !password || !role) {
      return res.status(400).json({ error: 'Missing required registration fields' });
    }

    if (!['admin', 'mediator', 'student'].includes(role)) {
      return res.status(400).json({ error: 'Invalid role selected' });
    }

    const allowedDomain = '@gla.ac.in';
    if (!email.toLowerCase().endsWith(allowedDomain)) {
      return res.status(400).json({ error: `Registration is only allowed with ${allowedDomain} email` });
    }

    if (role === 'admin') {
      const expectedAdminCode = process.env.ADMIN_CODE || 'admin123';
      if (adminCode !== expectedAdminCode) {
        return res.status(400).json({ error: 'Invalid admin code' });
      }
      // Check if admin already exists
      const existingAdmin = await User.findOne({ role: 'admin' });
      if (existingAdmin) {
        return res.status(409).json({ error: 'Admin account already exists. Only one admin is allowed.' });
      }
    }

    if (role === 'mediator') {
      const expectedMediatorCode = process.env.MEDIATOR_CODE || 'mediator123';
      if (mediatorCode !== expectedMediatorCode) {
        return res.status(400).json({ error: 'Invalid mediator code' });
      }
      // Check if mediator already exists
      const existingMediator = await User.findOne({ role: 'mediator' });
      if (existingMediator) {
        return res.status(409).json({ error: 'Mediator account already exists. Only one mediator is allowed.' });
      }
    }

    if (role === 'student' && !studentId) {
      return res.status(400).json({ error: 'Student ID is required for student registration' });
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(409).json({ error: 'Email already registered' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const newUser = new User({
      firstName,
      lastName,
      email,
      password: hashedPassword,
      role,
      studentId: role === 'student' ? studentId : undefined
    });

    await newUser.save();
    return res.status(201).json({ message: 'User registered successfully' });
  } catch (error) {
    console.error('Registration error:', error);
    return res.status(500).json({ error: 'Registration failed' });
  }
});

// Login route
app.post('/api/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    // Return user info (excluding password)
    return res.status(200).json({
      message: 'Login successful',
      user: {
        id: user._id,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        role: user.role,
        studentId: user.studentId
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({ error: 'Login failed' });
  }
});

// Check if roles are available for registration
app.get('/api/check-roles', async (req, res) => {
  try {
    const existingAdmin = await User.findOne({ role: 'admin' });
    const existingMediator = await User.findOne({ role: 'mediator' });

    return res.status(200).json({
      adminAvailable: !existingAdmin,
      mediatorAvailable: !existingMediator,
      studentAvailable: true // Students can always register
    });
  } catch (error) {
    console.error('Check roles error:', error);
    return res.status(500).json({ error: 'Failed to check role availability' });
  }
});

// API Routes

// Get all items
app.get('/api/items', async (req, res) => {
  try {
    const items = await Item.find();
    res.json(items);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Get item by ID
app.get('/api/items/:id', async (req, res) => {
  try {
    const item = await Item.findById(req.params.id);
    if (!item) return res.status(404).json({ message: 'Item not found' });
    res.json(item);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Create new item
app.post('/api/items', upload.single('proof'), async (req, res) => {
  try {
    const itemData = { ...req.body };
    if (req.file) {
      itemData.proof = `${req.protocol}://${req.get('host')}/uploads/${req.file.filename}`;
    }
    const item = new Item(itemData);
    const savedItem = await item.save();
    res.status(201).json(savedItem);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// Update item
app.put('/api/items/:id', async (req, res) => {
  try {
    const item = await Item.findByIdAndUpdate(req.params.id, req.body, {
      returnDocument: 'after',
      runValidators: true
    });
    if (!item) return res.status(404).json({ message: 'Item not found' });
    res.json(item);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// Delete item
app.delete('/api/items/:id', async (req, res) => {
  try {
    const item = await Item.findByIdAndDelete(req.params.id);
    if (!item) return res.status(404).json({ message: 'Item not found' });
    res.json({ message: 'Item deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});