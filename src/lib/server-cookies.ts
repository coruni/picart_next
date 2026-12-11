/**
 * 服务端 Cookie 工具函数
 * 用于 Next.js Server Components 和 Server Actions
 */

import { unstable_rethrow } from "next/navigation";

/**
 * 获取服务端 cookie
 *
 * 注意：`cookies()` 在静态预渲染阶段会抛出 `DYNAMIC_SERVER_USAGE`，这是 Next.js
 * 用来把路由切换为动态渲染的**控制流信号**，不是真正的异常。因此 catch 里必须先
 * 调 `unstable_rethrow` 把它原样抛回去，否则 Next.js 会误判该路由可静态化，
 * 继续尝试预渲染并在构建期报 "couldn't be rendered statically because it used cookies"。
 */
export async function getServerCookie(name: string): Promise<string | null> {
  // 确保只在服务端环境中运行
  if (typeof window !== 'undefined') {
    throw new Error('getServerCookie can only be used on the server side');
  }

  try {
    const { cookies } = await import('next/headers');
    const cookieStore = await cookies();
    const cookie = cookieStore.get(name);
    return cookie?.value || null;
  } catch (error) {
    // 先放行 Next.js 的内部控制流错误（DYNAMIC_SERVER_USAGE / redirect / notFound 等）
    unstable_rethrow(error);
    console.error('Error getting server cookie:', error);
    return null;
  }
}
