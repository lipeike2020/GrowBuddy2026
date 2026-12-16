const activities=['乒乓球','羽毛球','篮球','跳舞','围棋','引体向上','书法','少儿编程'];
// Index order is part of the backup format. Append only.
export const achievements=[
 '晨间准备','个人卫生','整理收纳','规律作息','运动习惯','绘画手工','音乐探索','自然观察','科学实验','创意搭建',
 '阅读积累','书写练习','趣味数学','表达交流','专注目标','自主规划','独立行动','责任担当','友善合作','情绪表达',
 ...activities,'跳绳','朗读'
];
export const medals=[
 '整理收纳','晨间准备','清洁约定','睡前收尾','跳绳','画完一本','小曲练成','观察笔记','科学实验','搭建成功',
 '读完一本','书写进步','趣味数学','朗读','专注约定','自己安排','独立出发','家务帮手','合作完成','心情日记',
 ...activities
];
export const awardCode=(type:'A'|'M',index:number)=>type+String(index+1).padStart(2,'0');
export const achievementIds=achievements.map((_,i)=>awardCode('A',i));
export const medalIds=medals.map((_,i)=>awardCode('M',i));
