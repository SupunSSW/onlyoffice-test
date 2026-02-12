import { createRouter, createWebHistory } from "vue-router";
import FilesPage from "./pages/FilesPage.vue";
import EditorPage from "./pages/EditorPage.vue";
import LoginPage from "./pages/LoginPage.vue";

export const router = createRouter({
    history: createWebHistory(),
    routes: [
        { path: "/login", component: LoginPage },
        { path: "/", component: FilesPage },
        { path: "/editor/:id", component: EditorPage },
    ],
});

router.beforeEach((to) => {
    const token = localStorage.getItem("authToken");
    if (to.path !== "/login" && !token) {
        return "/login";
    }
});