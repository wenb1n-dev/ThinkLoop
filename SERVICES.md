# 服务管理指南

## 快速命令

| 操作 | 命令 |
|------|------|
| 启动所有服务 | `npm run dev` |
| 关闭所有服务 | `npm run stop` |

## 单独操作

| 操作 | 命令 |
|------|------|
| 启动后端 | `npm run dev:backend` |
| 启动前端 | `npm run dev:frontend` |


## 服务端口

- 后端: `http://localhost:3001`
- 前端: `http://localhost:5173`

## 检查服务状态

```bash
lsof -i:3001 -i:5173 | grep LISTEN
```

## 故障排查

如果服务无法正常关闭，手动清理：
