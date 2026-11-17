FROM node:22.12.0-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
EXPOSE 8100
CMD ["npm", "start", "--", "--host", "0.0.0.0", "--port", "8100"]