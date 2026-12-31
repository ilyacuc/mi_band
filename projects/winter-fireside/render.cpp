#include <cstdio>
#include <cmath>
#include <algorithm>
#include <cstring>
using namespace std;
constexpr double tau=6.28318530718;
constexpr int W=400,H=983;
using byte3=unsigned char[3];
byte3 back[H][W],pic[H][W];
double sat(double a){return clamp(a,0.,1.);}
void blend(byte3 &c,double a,double r,double g,double b){
 double col[]={r,g,b};
 for(int k=0;k<3;k++) c[k]=clamp(c[k]+a*(col[k]-c[k])+.5,0.,255.);
}
void glow(double x,double y,double rx,double ry,double intensity,double r,double g,double b){
 for(int j=max(0,int(y/2-ry*1.3));j<min(H,int(y/2+ry*1.3));j++)
 for(int i=max(0,int(x/2-rx*1.3));i<min(W,int(x/2+rx*1.3));i++){
 double u=(2*i+1-x)/rx,v=(2*j+1-y)/ry;
 blend(pic[j][i],intensity*exp(-u*u-v*v),r,g,b);
 }
}
double bulbs[][5]={{60,898,10,2,0},{180,920,10,1,2.1},{225,930,8,2,3.8},{255,907,7,2,1.3},{320,941,8,1,5},
 {691,1201,5,1,1.5},{655,1296,8,2,2.3},{694,1337,9,2,5.3},{758,1360,7,1,.1},{593,1431,8,1,4.4},{681,1439,8,2,1.2}};
void lights(double t){
 for(auto &l:bulbs){
 auto [x,y,r,n,p]=l; if(y>1100)x-=4;
 double s=.5+.5*cos(n*t+p+.25*sin(t+p));
 glow(x,y,r*3.1,r*3.1,.39*s,255,158,26);
 glow(x,y,r*1.4,r*1.4,.74*(1-s),69,38,10);
 glow(x,y,r,r,s,255,254,182);
 glow(x,y,r*.54,r*.54,s,255,255,237);
 }
}
double logTop(double x){
 double points[][2]={{42,1495},{70,1494},{204,1420},{210,1423},{225,1450},{211,1460},{285,1477},{310,1493}};
 double h=1495;
 for(int k=1;k<8;k++){
 auto [a,b]=points[k-1];auto [c,d]=points[k];
 if(x>=a&&x<c)h=min(h,b+(x-a)*(d-b)/(c-a));
 }
 return h;
}
void fire(double t){
 double pulse=.5+.21*sin(4*t)+.18*cos(6*t+.6)+.11*sin(9*t);
 glow(182,1405,171,161,.12+.12*pulse,255,112,9);
 glow(178,1506,69,18,.28+.37*pulse,255,220,65);
 glow(263,1640,156,48,.09*pulse,255,180,51);
 double tongues[][4]={{88,125,24,5},{123,183,35,3},{166,234,43,4},{207,197,36,3},{251,136,28,5}};
 for(int j=589;j<750;j++)for(int i=21;i<156;i++){
 double x=i*2+1,y=j*2+1,h=1488-y,u=(x-172)/98;
 double mask=sat((logTop(x)-y)/3)*sat((y-1188-.004*(x-173)*(x-173))/12);
 if(!mask)continue;
 double a=h*.038-6*t,b=h*.074-9*t;
 double wind=(13*sin(a+u)+6*sin(b+u*2)+7*cos(2*t))*sat(h/170);
 double f=-2;
 for(int k=0;k<5;k++){
 auto [center,len,w,rate]=tongues[k];
 double p=4.3*k,z=h/(len*(1+.125*sin((rate+1)*t+p)+.08*cos(7*t+p)));
 double axis=center+(175-center)*z*.19+wind+(5+8*z)*sin(a+p+u);
 double d=(x-axis)/w;
 double heat=1-z-1.19*d*d+.083*sin(b+p+u*3)+.043*cos(h*.12-12*t+u*6+p);
 f=max(f,heat);
 }
 double grain=.023*sin(.56*x+.16*h-10*t+2*sin(b))+.036*cos(.31*x-.08*h+4*t+sin(a));
 f+=grain+.05*sin(.19*x+.049*h-7*t+sin(b));
 auto &c=pic[j][i];
 blend(c,mask*sat((f+.19)*2)*.61,255,93,4);
 double v=f+.055*sin(u*13+a);
 double r=233+22*sat(v*6),g=77+111*sat(v*2)+58*sat((v-.47)*3),bl=8+38*sat(v*2)+134*sat((v-.47)*2.6);
 blend(c,mask*sat(f*26)*.97,r,g,bl);
 }
 for(int k=0;k<11;k++){
 double s=fmod(.618*k+(2+k%3)*t/tau,1.),x=174+92*sin(k*2.7)+10*sin(s*9+k),y=1420-s*(151+63*cos(k*4));
 double bright=pow(sin(s*tau/2),2);
 glow(x,y,5,8,.35*bright,255,130,21);
 glow(x,y,2,4,bright,255,228,121);
 }
}
#include <random>
void snow(double t){
 std::mt19937 rand(542);
 auto R=[&](){return rand()/4294967296.;};
 for(int k=0;k<98;k++){
  double depth=R(), phi=tau*R(), a=R(), b=R();
  double h=760-240*depth;
  double s=fmod(a+(depth>.85?2:1)*t/tau,1.);
  double y=550+s*h;
  // Shorter trajectories fade into the distant drifts.
  double x=400+380*b+24*sin(t+phi)+10*sin(3*t+phi*2)+7*sin(2*t);
  double r=1.6+3.1*depth*depth;
  double gain=(.48+.5*depth)*sat((1-s)*8)*(.92+.08*cos(4*t+phi));
  for(int j=int(y/2)-5;j<=int(y/2)+5;j++)
  for(int i=int(x/2)-5;i<=int(x/2)+5;i++){
   double X=2*i+1,Y=2*j+1;
   if(X<432||X>748||Y<670-.14*(X-430)||Y>1241)continue;
   if(fabs(X-590-.018*(Y-900))<12||fabs(Y-872+.081*(X-430))<13)continue;
   auto &bg=back[j][i];
   if(bg[2]<bg[0]+12||bg[2]<bg[1]+6)continue;
   double v=(Y-y)/(r*1.14),u=(X-x)/r+.16*v;
   blend(pic[j][i],gain*sat(1.38*exp(-u*u-v*v)),244,249,255);
  }
 }
}
int main(){
 if(fread(back,1,sizeof back,stdin)!=sizeof back)return 1;
 for(int n=0;n<100;n++){
 memcpy(pic,back,sizeof back);
 snow(tau*n/100);lights(tau*n/100);fire(tau*n/100);
 fwrite(pic,1,sizeof pic,stdout);
 }
}
