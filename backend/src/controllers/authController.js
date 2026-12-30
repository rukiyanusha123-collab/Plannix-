import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { randomUUID } from "crypto";
import { pool } from "../config/db";
const generateToken = (userId) => {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
        throw new Error("JWT_SECRET is missing in .env file");
    }
    return jwt.sign({ userId }, secret, { expiresIn: "7d" });
};
// REGISTER
export const register = async (req, res) => {
    try {
        const { name, email, password } = req.body;
        if (typeof name !== "string" ||
            typeof email !== "string" ||
            typeof password !== "string" ||
            !name.trim() ||
            !email.trim() ||
            !password) {
            return res.status(400).json({
                message: "All fields are required",
            });
        }
        if (password.length < 6) {
            return res.status(400).json({
                message: "Password must be at least 6 characters",
            });
        }
        const normalizedEmail = email.trim().toLowerCase();
        const existingUser = await pool.query("SELECT id FROM users WHERE LOWER(email) = $1", [normalizedEmail]);
        if (existingUser.rows.length > 0) {
            return res.status(409).json({
                message: "Email already registered. Please login.",
            });
        }
        const hashedPassword = await bcrypt.hash(password, 10);
        const userId = randomUUID();
        const result = await pool.query(`INSERT INTO users (id, name, email, password)
       VALUES ($1, $2, $3, $4)
       RETURNING id, name, email`, [userId, name.trim(), normalizedEmail, hashedPassword]);
        const user = result.rows[0];
        const token = generateToken(user.id);
        return res.status(201).json({
            message: "Registration successful",
            token,
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
            },
        });
    }
    catch (error) {
        console.error("Register Error:", error);
        if (typeof error === "object" &&
            error !== null &&
            "code" in error &&
            error.code === "23505") {
            return res.status(409).json({
                message: "Email already registered. Please login.",
            });
        }
        return res.status(500).json({
            message: "Registration failed",
        });
    }
};
// LOGIN
export const login = async (req, res) => {
    try {
        const { email, password } = req.body;
        if (typeof email !== "string" ||
            typeof password !== "string" ||
            !email.trim() ||
            !password) {
            return res.status(400).json({
                message: "Email and password are required",
            });
        }
        const normalizedEmail = email.trim().toLowerCase();
        const result = await pool.query(`SELECT id, name, email, password
       FROM users
       WHERE LOWER(email) = $1`, [normalizedEmail]);
        if (result.rows.length === 0) {
            return res.status(401).json({
                message: "Invalid email or password",
            });
        }
        const user = result.rows[0];
        const isPasswordValid = await bcrypt.compare(password, user.password);
        if (!isPasswordValid) {
            return res.status(401).json({
                message: "Invalid email or password",
            });
        }
        const token = generateToken(user.id);
        return res.status(200).json({
            message: "Login successful",
            token,
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
            },
        });
    }
    catch (error) {
        console.error("Login Error:", error);
        return res.status(500).json({
            message: "Login failed",
        });
    }
};
// GET CURRENT USER
export const getMe = async (req, res) => {
    try {
        const userId = req.userId;
        const result = await pool.query(`SELECT id, name, email
       FROM users
       WHERE id = $1`, [userId]);
        if (result.rows.length === 0) {
            return res.status(404).json({
                message: "User not found",
            });
        }
        const user = result.rows[0];
        return res.status(200).json({
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
            },
        });
    }
    catch (error) {
        console.error("Get Me Error:", error);
        return res.status(500).json({
            message: "Failed to fetch user",
        });
    }
};
