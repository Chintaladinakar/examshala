-- CreateTable
CREATE TABLE "TeacherWorkspaceProfile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "phone" TEXT,
    "qualification" TEXT,
    "experienceYears" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TeacherWorkspaceProfile_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TeacherWorkspaceProfile_workspaceId_idx" ON "TeacherWorkspaceProfile"("workspaceId");

-- CreateIndex
CREATE UNIQUE INDEX "TeacherWorkspaceProfile_userId_workspaceId_key" ON "TeacherWorkspaceProfile"("userId", "workspaceId");

-- AddForeignKey
ALTER TABLE "TeacherWorkspaceProfile" ADD CONSTRAINT "TeacherWorkspaceProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeacherWorkspaceProfile" ADD CONSTRAINT "TeacherWorkspaceProfile_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
