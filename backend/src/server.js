import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import connectDB from "./config/db";
import { pool } from "./config/db";
import authRoutes from "./routes/authRoutes";
import taskRoutes from "./routes/taskRoutes";
dotenv.config();
const app = express();
const PORT = Number(process.env.PORT) || 5000;
app.use(cors({
    origin: process.env.FRONTEND_URL
        ? process.env.FRONTEND_URL.split(",").map((url) => url.trim())
        : "http://localhost:5173",
}));
app.use(express.json());
app.get("/", (_req, res) => {
    res.json({ message: "Plannix Backend is Running 🌿" });
});
app.get("/api/health", async (_req, res) => {
    try {
        await pool.query("SELECT 1");
        res.status(200).json({
            status: "OK",
            database: "PostgreSQL",
        });
    }
    catch {
        res.status(500).json({
            status: "ERROR",
            database: "Unavailable",
        });
    }
});
app.use("/api/auth", authRoutes);
app.use("/api/tasks", taskRoutes);
const startServer = async () => {
    try {
        await connectDB();
        app.listen(PORT, () => {
            console.log(`Plannix server running on port ${PORT}`);
        });
    }
    catch (error) {
        console.error("Server startup failed:", error);
        process.exit(1);
    }
};
startServer();
