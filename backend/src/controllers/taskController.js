import { randomUUID } from "crypto";
import { pool } from "../config/db";
const taskColumns = `
  id AS "_id",
  user_id AS "userId",
  title,
  description,
  category,
  priority,
  status,
  due,
  created_at AS "createdAt",
  updated_at AS "updatedAt"
`;
const getDueTimestamp = (due) => {
    if (due === "Today") {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        return today.getTime();
    }
    const date = new Date(due);
    return Number.isNaN(date.getTime()) ? Infinity : date.getTime();
};
// GET ALL TASKS + FILTERING + SORTING
export const getTasks = async (req, res) => {
    try {
        const { status, category, priority, search, sortBy, dueFilter, } = req.query;
        const conditions = ["user_id = $1"];
        const values = [req.userId];
        const addFilter = (condition, value) => {
            values.push(value);
            conditions.push(condition.replace("?", `$${values.length}`));
        };
        if (status === "Active") {
            conditions.push(`status IN ('todo', 'in-progress')`);
        }
        else if (status === "Completed") {
            conditions.push(`status = 'completed'`);
        }
        else if (status === "todo" || status === "in-progress") {
            addFilter("status = ?", status);
        }
        if (category && category !== "All") {
            addFilter("category = ?", category);
        }
        if (priority && priority !== "All") {
            addFilter("priority = ?", priority);
        }
        if (typeof search === "string" && search.trim()) {
            values.push(`%${search.trim()}%`);
            conditions.push(`(title ILIKE $${values.length} OR description ILIKE $${values.length})`);
        }
        const query = `
      SELECT ${taskColumns}
      FROM tasks
      WHERE ${conditions.join(" AND ")}
    `;
        const result = await pool.query(query, values);
        let tasks = result.rows;
        // DUE DATE FILTER
        if (typeof dueFilter === "string" && dueFilter !== "All") {
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            const todayTime = today.getTime();
            tasks = tasks.filter((task) => {
                if (!task.due)
                    return false;
                if (task.due === "Today") {
                    return dueFilter === "Today";
                }
                const dueTime = getDueTimestamp(task.due);
                if (!Number.isFinite(dueTime))
                    return false;
                if (dueFilter === "Today") {
                    return dueTime === todayTime;
                }
                if (dueFilter === "Upcoming") {
                    return dueTime > todayTime;
                }
                if (dueFilter === "Overdue") {
                    return dueTime < todayTime && task.status !== "completed";
                }
                return true;
            });
        }
        // SORTING
        if (sortBy === "Newest") {
            tasks.sort((a, b) => new Date(b.createdAt).getTime() -
                new Date(a.createdAt).getTime());
        }
        else if (sortBy === "Oldest") {
            tasks.sort((a, b) => new Date(a.createdAt).getTime() -
                new Date(b.createdAt).getTime());
        }
        else if (sortBy === "Priority") {
            const priorityOrder = {
                High: 1,
                Medium: 2,
                Low: 3,
            };
            tasks.sort((a, b) => (priorityOrder[a.priority] || 4) -
                (priorityOrder[b.priority] || 4));
        }
        else if (sortBy === "Due date") {
            tasks.sort((a, b) => getDueTimestamp(a.due) - getDueTimestamp(b.due));
        }
        else {
            tasks.sort((a, b) => new Date(b.createdAt).getTime() -
                new Date(a.createdAt).getTime());
        }
        return res.status(200).json({ tasks });
    }
    catch (error) {
        console.error("Get Tasks Error:", error);
        return res.status(500).json({
            message: "Failed to fetch tasks",
        });
    }
};
// CREATE TASK
export const createTask = async (req, res) => {
    try {
        const { title, description, category, priority, status, due } = req.body;
        if (typeof title !== "string" || !title.trim()) {
            return res.status(400).json({
                message: "Task title is required",
            });
        }
        const validPriorities = ["High", "Medium", "Low"];
        const validStatuses = ["todo", "in-progress", "completed"];
        if (priority && !validPriorities.includes(priority)) {
            return res.status(400).json({
                message: "Invalid task priority",
            });
        }
        if (status && !validStatuses.includes(status)) {
            return res.status(400).json({
                message: "Invalid task status",
            });
        }
        const taskId = randomUUID();
        const result = await pool.query(`INSERT INTO tasks
       (id, user_id, title, description, category, priority, status, due)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING ${taskColumns}`, [
            taskId,
            req.userId,
            title.trim(),
            description ?? "",
            category ?? "Development",
            priority ?? "Medium",
            status ?? "todo",
            due ?? "Today",
        ]);
        return res.status(201).json({
            message: "Task created successfully",
            task: result.rows[0],
        });
    }
    catch (error) {
        console.error("Create Task Error:", error);
        return res.status(500).json({
            message: "Failed to create task",
        });
    }
};
// UPDATE TASK
export const updateTask = async (req, res) => {
    try {
        const allowedFields = [
            "title",
            "description",
            "category",
            "priority",
            "status",
            "due",
        ];
        const updates = [];
        const values = [];
        for (const field of allowedFields) {
            if (req.body[field] !== undefined) {
                if (field === "title" &&
                    (typeof req.body[field] !== "string" || !req.body[field].trim())) {
                    return res.status(400).json({
                        message: "Task title is required",
                    });
                }
                if (field === "priority" &&
                    !["High", "Medium", "Low"].includes(req.body[field])) {
                    return res.status(400).json({
                        message: "Invalid task priority",
                    });
                }
                if (field === "status" &&
                    !["todo", "in-progress", "completed"].includes(req.body[field])) {
                    return res.status(400).json({
                        message: "Invalid task status",
                    });
                }
                values.push(field === "title" ? req.body[field].trim() : req.body[field]);
                const column = field === "userId" ? "user_id" : field;
                updates.push(`${column} = $${values.length}`);
            }
        }
        if (updates.length === 0) {
            return res.status(400).json({
                message: "No valid fields provided",
            });
        }
        values.push(new Date());
        updates.push(`updated_at = $${values.length}`);
        values.push(req.params.id);
        const taskIdPosition = values.length;
        values.push(req.userId);
        const userIdPosition = values.length;
        const result = await pool.query(`UPDATE tasks
       SET ${updates.join(", ")}
       WHERE id = $${taskIdPosition}
       AND user_id = $${userIdPosition}
       RETURNING ${taskColumns}`, values);
        if (result.rows.length === 0) {
            return res.status(404).json({
                message: "Task not found",
            });
        }
        return res.status(200).json({
            message: "Task updated successfully",
            task: result.rows[0],
        });
    }
    catch (error) {
        console.error("Update Task Error:", error);
        return res.status(500).json({
            message: "Failed to update task",
        });
    }
};
// DELETE TASK
export const deleteTask = async (req, res) => {
    try {
        const result = await pool.query(`DELETE FROM tasks
       WHERE id = $1 AND user_id = $2
       RETURNING id`, [req.params.id, req.userId]);
        if (result.rows.length === 0) {
            return res.status(404).json({
                message: "Task not found",
            });
        }
        return res.status(200).json({
            message: "Task deleted successfully",
        });
    }
    catch (error) {
        console.error("Delete Task Error:", error);
        return res.status(500).json({
            message: "Failed to delete task",
        });
    }
};
// CLEAR ALL TASKS
export const clearTasks = async (req, res) => {
    try {
        await pool.query("DELETE FROM tasks WHERE user_id = $1", [req.userId]);
        return res.status(200).json({
            message: "All tasks cleared successfully",
        });
    }
    catch (error) {
        console.error("Clear Tasks Error:", error);
        return res.status(500).json({
            message: "Failed to clear tasks",
        });
    }
};
