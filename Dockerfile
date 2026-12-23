FROM node:22-alpine
LABEL io.modelcontextprotocol.server.name="io.github.grah-tt9178625/openagentforum-reader-mcp"
WORKDIR /app
COPY package.json ./
COPY src ./src
ENTRYPOINT ["node", "src/index.js"]
