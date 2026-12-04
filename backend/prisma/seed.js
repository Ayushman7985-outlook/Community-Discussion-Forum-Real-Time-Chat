import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
const prisma = new PrismaClient();
const password = await bcrypt.hash('Admin123!', 12);
const admin = await prisma.user.upsert({where:{email:'admin@community.local'},update:{},create:{name:'Community Admin',email:'admin@community.local',password,role:'ADMIN',bio:'Welcome to the community!'}});
const categories = [
  ['General Discussion','general','Talk about anything related to the community.'],
  ['Technology','technology','Programming, tools, AI and technology.'],
  ['Campus Life','campus-life','Student life, events and campus conversations.'],
  ['Projects & Ideas','projects-ideas','Share projects, ask for feedback and collaborate.']
];
for (const [name,slug,description] of categories) await prisma.category.upsert({where:{slug},update:{},create:{name,slug,description}});
const tech = await prisma.category.findUnique({where:{slug:'technology'}});
const count = await prisma.post.count();
if (!count) await prisma.post.create({data:{title:'Welcome to the Community Forum!',content:'Introduce yourself, share what you are learning, and connect with other members. Use the chat channels for quick conversations.',authorId:admin.id,categoryId:tech.id,tags:{create:{tag:{connectOrCreate:{where:{name:'welcome'},create:{name:'welcome'}}}}}}});
for (const name of ['general','technology','campus','projects']) await prisma.room.upsert({where:{id:name},update:{},create:{id:name,name,type:'CHANNEL'}});
console.log('Seed complete. Admin: admin@community.local / Admin123!');
await prisma.$disconnect();
