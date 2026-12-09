import { pool } from "./db.js";
async function testDatabase() {
    try {
        const result = await pool.query("SELECT current_database() AS database, current_user AS username");
        console.log("Database connection successful:");
        console.log(result.rows[0]);
    }
    catch (error) {
        console.error("Database connection failed:", error);
    }
    finally {
        await pool.end();
    }
}
testDatabase();
//# sourceMappingURL=db-test.js.map