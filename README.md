# Cloud-Based Campus Lost and Found Management System

A web-based application for students and faculty to report, search, and recover lost or found items on campus.

## Architecture

```text
User (Browser) → Web App (HTML/CSS/JS) → Cloud Backend (Node.js + Express REST API)
                                              ├── Cloud Database (Amazon RDS PostgreSQL / Supabase)
                                              └── Cloud Object Storage (Amazon S3 / Supabase Storage)
```

- **Frontend:** Clean, responsive HTML/CSS/JS served by the backend (`public/`).
- **Backend REST API:** Express server (`server.js`, `src/routes/`) handling JWT authentication, item reporting, multipart image uploads, search/filtering, and status updates (`open` → `recovered` → `closed`).
- **Cloud Database:** Amazon RDS (PostgreSQL) — tables are created automatically on startup — or Supabase PostgreSQL (`supabase/schema.sql`).
- **Cloud Object Storage:** Amazon S3 (`@aws-sdk/client-s3`) or Supabase Storage (`item-images` bucket) for uploaded item photos.
- **Local Fallback:** If no cloud environment variables are set, the app automatically uses local SQLite (`data/local.db`) and `uploads/` so you can test offline.

---

## Run Locally

```bash
npm install
npm start
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

Run automated tests:

```bash
npm test
```

---

## Connect to AWS (S3 + RDS PostgreSQL + EC2 Free Tier)

### 1. Create an Amazon S3 Bucket (Cloud Object Storage)
1. Open **AWS Console → S3 → Create bucket** (e.g., `campus-lost-found-images`, region `ap-south-1`).
2. Under **Block Public Access**, uncheck *Block all public access* (so uploaded item images can be viewed in the browser).
3. After creating the bucket, go to **Permissions → Bucket policy** and add:
   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       {
         "Sid": "PublicReadImages",
         "Effect": "Allow",
         "Principal": "*",
         "Action": "s3:GetObject",
         "Resource": "arn:aws:s3:::YOUR_BUCKET_NAME/items/*"
       }
     ]
   }
   ```
4. Open **IAM → Users → Create user** (e.g., `lost-found-app`), attach `AmazonS3FullAccess` (or a policy scoped to your bucket), then go to **Security credentials → Create access key** (`Application running outside AWS`) and save the **Access Key ID** and **Secret Access Key**.

### 2. Create an Amazon RDS PostgreSQL Database (Cloud Database)
1. Open **AWS Console → RDS → Create database**.
2. Choose **PostgreSQL** and the **Free tier** template (`db.t3.micro` or `db.t4g.micro`).
3. Set a DB instance identifier (e.g., `lost-found-db`), master username (`postgres`), and password.
4. Under **Connectivity**, set **Public access** to **Yes** (or allow your EC2 security group) and allow inbound **PostgreSQL (port 5432)** in the VPC security group.
5. Once status is **Available**, copy the **Endpoint** and construct:
   ```text
   DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@YOUR_RDS_ENDPOINT:5432/postgres
   ```
   *(The app creates the `users` and `items` tables automatically on first startup.)*

### 3. Configure `.env` and Test
Copy `.env.example` to `.env` and fill in your AWS values:
```env
PORT=3000
JWT_SECRET=your-long-random-secret

DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@YOUR_RDS_ENDPOINT:5432/postgres
DATABASE_SSL=true
AWS_REGION=ap-south-1
AWS_ACCESS_KEY_ID=your-access-key-id
AWS_SECRET_ACCESS_KEY=your-secret-access-key
AWS_S3_BUCKET=campus-lost-found-images
```
Run `npm start` — the header badge will show **Cloud: AWS**.

### 4. Deploy Backend + Frontend to AWS EC2 (Cloud Hosting)
1. Launch an **Ubuntu** `t2.micro` / `t3.micro` (Free tier) instance in **AWS EC2**.
2. In the EC2 **Security Group**, allow inbound **TCP 22 (SSH)** and **TCP 3000** (or **80**).
3. SSH into the instance, install Node.js 20+, upload/clone this repo, create `.env`, and run:
   ```bash
   npm install
   npm start
   ```
4. Access your live cloud application at `http://YOUR_EC2_PUBLIC_IP:3000`.
