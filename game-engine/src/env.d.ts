/// <reference types="vite/client" />

// 显式以 data URI 内联的图片资源（?inline 后缀），由 Vite 在构建时转为 base64。
// 这样贴图不依赖运行时文件请求，在 file:// 本地页面下也不会被 CORS 限制。
declare module '*.png?inline' {
  const dataUri: string
  export default dataUri
}
