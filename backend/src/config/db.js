import { Pool } from "pg";
import dotenv from "dotenv";
dotenv.config();
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
    throw new Error("DATABASE_URL is missing in .env file");
}
export const pool = new Pool({
    connectionString: databaseUrl,
});
const connectDB = async () => {
    try {
        const result = await pool.query("SELECT current_database()");
        console.log("PostgreSQL Connected Successfully");
        console.log("Database Name:", result.rows[0].current_database);
    }
    catch (error) {
        console.error("PostgreSQL Connection Failed:", error);
        process.exit(1);
    }
};
export default connectDB;
