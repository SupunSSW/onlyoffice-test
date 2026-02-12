import { createRouter, createWebHistory } from "vue-router";
import FilesPage from "./pages/FilesPage.vue";
import EditorPage from "./pages/EditorPage.vue";

export const router = createRouter({
    history: createWebHistory(),
    routes: [
        { path: "/", component: FilesPage },
        { path: "/editor/:id", component: EditorPage },
    ],
});
