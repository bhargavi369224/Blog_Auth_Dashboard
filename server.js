
require("dotenv").config();

const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const path = require("path");
const db = require("./database");
const authenticateToken = require("./middleware/auth");

const app = express();
const PORT = process.env.PORT || 3000;

if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET is missing in .env");
}

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(express.static(path.join(__dirname, "public")));

// HOME PAGE
app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "public", "index.html"));
});

// USER REGISTRATION
app.post("/api/register", async (req, res) => {
    try {
        const { name, email, password } = req.body;

        if (!name || !email || !password) {
            return res.status(400).json({
                message: "All fields are required"
            });
        }

        if (password.length < 8) {
            return res.status(400).json({
                message: "Password must contain at least 8 characters"
            });
        }

        const hashedPassword = await bcrypt.hash(password, 12);

        db.run(
            `INSERT INTO users (name, email, password)
             VALUES (?, ?, ?)`,
            [name.trim(), email.trim().toLowerCase(), hashedPassword],
            function (err) {
                if (err) {
                    if (err.message.includes("UNIQUE")) {
                        return res.status(409).json({
                            message: "Email already registered"
                        });
                    }

                    return res.status(500).json({
                        message: "Registration failed"
                    });
                }

                res.status(201).json({
                    message: "Registration successful",
                    userId: this.lastID
                });
            }
        );
    } catch (error) {
        res.status(500).json({
            message: "Server error"
        });
    }
});

// USER LOGIN
app.post("/api/login", (req, res) => {
    const { email, password } = req.body;

    if (!email || !password) {
        return res.status(400).json({
            message: "Email and password are required"
        });
    }

    db.get(
        "SELECT * FROM users WHERE email = ?",
        [email.trim().toLowerCase()],
        async (err, user) => {
            if (err) {
                return res.status(500).json({
                    message: "Database error"
                });
            }

            if (!user) {
                return res.status(401).json({
                    message: "Invalid email or password"
                });
            }

            const validPassword = await bcrypt.compare(
                password,
                user.password
            );

            if (!validPassword) {
                return res.status(401).json({
                    message: "Invalid email or password"
                });
            }

            const token = jwt.sign(
                { id: user.id, email: user.email },
                process.env.JWT_SECRET,
                { expiresIn: "1h" }
            );

            res.json({
                message: "Login successful",
                token,
                user: {
                    id: user.id,
                    name: user.name,
                    email: user.email
                }
            });
        }
    );
});

// PROTECTED USER PROFILE
app.get("/api/profile", authenticateToken, (req, res) => {
    db.get(
        "SELECT id, name, email, created_at FROM users WHERE id = ?",
        [req.user.id],
        (err, user) => {
            if (err) {
                return res.status(500).json({
                    message: "Database error"
                });
            }

            if (!user) {
                return res.status(404).json({
                    message: "User not found"
                });
            }

            res.json(user);
        }
    );
});

// UPDATE PROFILE
app.put("/api/profile", authenticateToken, (req, res) => {
    const { name } = req.body;

    if (!name || !name.trim()) {
        return res.status(400).json({
            message: "Name is required"
        });
    }

    db.run(
        "UPDATE users SET name = ? WHERE id = ?",
        [name.trim(), req.user.id],
        function (err) {
            if (err) {
                return res.status(500).json({
                    message: "Profile update failed"
                });
            }

            res.json({
                message: "Profile updated successfully"
            });
        }
    );
});

// CREATE BLOG
app.post("/api/blogs", authenticateToken, (req, res) => {
    const { title, content } = req.body;

    if (!title || !content) {
        return res.status(400).json({
            message: "Title and content are required"
        });
    }

    db.run(
        `INSERT INTO blogs (user_id, title, content)
         VALUES (?, ?, ?)`,
        [req.user.id, title.trim(), content.trim()],
        function (err) {
            if (err) {
                return res.status(500).json({
                    message: "Blog creation failed"
                });
            }

            res.status(201).json({
                message: "Blog created successfully",
                blogId: this.lastID
            });
        }
    );
});

// DISPLAY ONLY LOGGED-IN USER'S BLOGS
app.get("/api/blogs", authenticateToken, (req, res) => {
    db.all(
        `SELECT id, title, content, created_at
         FROM blogs
         WHERE user_id = ?
         ORDER BY id DESC`,
        [req.user.id],
        (err, blogs) => {
            if (err) {
                return res.status(500).json({
                    message: "Could not fetch blogs"
                });
            }

            res.json(blogs);
        }
    );
});

// UPDATE OWN BLOG
app.put("/api/blogs/:id", authenticateToken, (req, res) => {
    const { title, content } = req.body;

    if (!title || !content) {
        return res.status(400).json({
            message: "Title and content are required"
        });
    }

    db.run(
        `UPDATE blogs
         SET title = ?, content = ?
         WHERE id = ? AND user_id = ?`,
        [title.trim(), content.trim(), req.params.id, req.user.id],
        function (err) {
            if (err) {
                return res.status(500).json({
                    message: "Blog update failed"
                });
            }

            if (this.changes === 0) {
                return res.status(404).json({
                    message: "Blog not found"
                });
            }

            res.json({
                message: "Blog updated successfully"
            });
        }
    );
});

// DELETE OWN BLOG
app.delete("/api/blogs/:id", authenticateToken, (req, res) => {
    db.run(
        "DELETE FROM blogs WHERE id = ? AND user_id = ?",
        [req.params.id, req.user.id],
        function (err) {
            if (err) {
                return res.status(500).json({
                    message: "Blog deletion failed"
                });
            }

            if (this.changes === 0) {
                return res.status(404).json({
                    message: "Blog not found"
                });
            }

            res.json({
                message: "Blog deleted successfully"
            });
        }
    );
});

// START SERVER
app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
});
