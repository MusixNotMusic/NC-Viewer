<script setup>
import { ref } from 'vue'

const count = ref(0)
</script>

<template>
  <div class="hello">
    <h2>欢迎使用 Vue 3</h2>
    <p>这是一个使用 Composition API 的示例组件</p>
    <button @click="count++">点击次数: {{ count }}</button>
  </div>
</template>

<style scoped>
.hello {
  padding: 20px;
}

button {
  background-color: #42b883;
  color: white;
  border: none;
  padding: 10px 20px;
  font-size: 16px;
  border-radius: 4px;
  cursor: pointer;
  margin-top: 20px;
}

button:hover {
  background-color: #3aa876;
}
</style>
