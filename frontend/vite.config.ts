import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

export default defineConfig({
    plugins: [vue()],
    server: {
        proxy: {
            "/api": "http://localhost:3000",
            "/files": "http://localhost:3000",
            "/onlyoffice": "http://localhost:3000",
        },
    },
});
