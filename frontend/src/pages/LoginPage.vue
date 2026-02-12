<script setup lang="ts">
import { ref } from "vue";
import { useRouter } from "vue-router";

const router = useRouter();
const username = ref("");
const password = ref("");
const error = ref("");

async function handleLogin() {
  error.value = "";
  try {
    const res = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: username.value, password: password.value }),
    });

    if (!res.ok) {
      error.value = "Invalid credentials";
      return;
    }

    const data = await res.json();
    localStorage.setItem("authToken", data.token);
    router.push("/");
  } catch {
    error.value = "Login failed";
  }
}
</script>

<template>
  <div class="login-wrapper">
    <form class="login-box" @submit.prevent="handleLogin">
      <h2>Login</h2>
      <input v-model="username" placeholder="Username" autocomplete="username" />
      <input v-model="password" type="password" placeholder="Password" autocomplete="current-password" />
      <button type="submit">Login</button>
      <div v-if="error" class="error">{{ error }}</div>
    </form>
  </div>
</template>

<style scoped>
.login-wrapper {
  display: flex;
  justify-content: center;
  align-items: center;
  height: 100vh;
  background: #f5f5f5;
}
.login-box {
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: 280px;
  padding: 32px;
  background: #fff;
  border-radius: 8px;
  box-shadow: 0 2px 8px rgba(0,0,0,0.1);
}
.login-box h2 {
  margin: 0 0 8px;
  text-align: center;
}
.login-box input {
  padding: 8px 12px;
  border: 1px solid #ccc;
  border-radius: 4px;
  font-size: 14px;
}
.login-box button {
  padding: 10px;
  background: #4a90d9;
  color: #fff;
  border: none;
  border-radius: 4px;
  font-size: 14px;
  cursor: pointer;
}
.login-box button:hover {
  background: #357abd;
}
.error {
  color: #d32f2f;
  font-size: 13px;
  text-align: center;
}
</style>