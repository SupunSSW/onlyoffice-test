import { createRouter, createWebHistory } from "vue-router";
import FilesPage from "./pages/FilesPage.vue";
import EditorPage from "./pages/EditorPage.vue";
import LoginPage from "./pages/LoginPage.vue";
import SignPage from "./pages/SignPage.vue";

export const router = createRouter({
    history: createWebHistory(),
    routes: [
        { path: "/login", component: LoginPage },
        { path: "/", component: FilesPage },
        { path: "/editor/:id", component: EditorPage },
        { path: "/sign/:id", component: SignPage },
    ],
});

router.beforeEach((to) => {
    const token = localStorage.getItem("authToken");
    if (to.path !== "/login" && !token) {
        return "/login";
    }
});