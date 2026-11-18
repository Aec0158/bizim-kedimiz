export const SHOP_CATEGORIES=[['decor','Mobilya ve dekor'],['look','Kedi görünümü'],['food','Eski ödüller'],['gift','Partnere hediye']]
// retired: no longer sold (replaced by the Kiler treats); rooms that still have stock can use it.
// kind: durable = bir kez alınır ve sahip olunur; consumable = stoka eklenir, kullanınca biter.
// slot: görünüm ürünlerinin yazıldığı pet alanı; product/wallpaper: oda düzenleyicisindeki karşılığı.
export const SHOP_ITEMS=[
 {id:'velvetSofa',category:'decor',kind:'durable',title:'Kadife Kanepe',icon:'🛋️',price:160,stars:0,product:'velvetSofa',base:'sofa',color:'#8f5f8a',detail:'Mor kadife, iki kişilik ve kedi tüyü tutmayan cinsten.'},
 {id:'moonLamp',category:'decor',kind:'durable',title:'Ay Lambası',icon:'🌙',price:120,stars:0,product:'moonLamp',base:'starLamp',color:'#f1e3a4',detail:'Gece odaya yumuşak sarı bir ışık verir.'},
 {id:'cloudRug',category:'decor',kind:'durable',title:'Bulut Halı',icon:'☁️',price:90,stars:0,product:'cloudRug',base:'rug',color:'#dfe8f2',detail:'Misket en çok bunun üstünde uyumayı sever.'},
 {id:'catCastle',category:'decor',kind:'durable',title:'Kedi Şatosu',icon:'🏰',price:220,stars:150,product:'catCastle',base:'scratchingPost',color:'#c89b6d',detail:'Üç katlı tırmalama kulesi.'},
 {id:'wallHearts',category:'decor',kind:'durable',title:'Kalpli Duvar Kâğıdı',icon:'💗',price:80,stars:0,wallpaper:'hearts',detail:'Bütün odalarda seçilebilir yeni desen.'},
 {id:'wallWaves',category:'decor',kind:'durable',title:'Dalgalı Duvar Kâğıdı',icon:'🌊',price:80,stars:80,wallpaper:'waves',detail:'Sakin, deniz kenarı havası.'},
 {id:'coatLavender',category:'look',kind:'durable',title:'Lavanta Tüy',icon:'💜',price:150,stars:0,slot:'coat',value:'lavender',color:'#b9a3d6',detail:'Masalsı açık mor tüy rengi.'},
 {id:'coatGalaxy',category:'look',kind:'durable',title:'Yıldızlı Gece Tüyü',icon:'🌌',price:250,stars:200,slot:'coat',value:'galaxy',color:'#2f3a63',detail:'Koyu lacivert, üstünde minik yıldızlar.'},
 {id:'accScarf',category:'look',kind:'durable',title:'Örgü Atkı',icon:'🧣',price:70,stars:0,slot:'accessory',value:'scarf',detail:'Kış akşamları için.'},
 {id:'accGlasses',category:'look',kind:'durable',title:'Yuvarlak Gözlük',icon:'👓',price:90,stars:0,slot:'accessory',value:'glasses',detail:'Kitap kurdu bir kedi.'},
 {id:'accFlowerCrown',category:'look',kind:'durable',title:'Çiçek Tacı',icon:'🌸',price:140,stars:100,slot:'accessory',value:'flowerCrown',detail:'Bahar gelince takılır.'},
 {id:'toyFeather',category:'look',kind:'durable',title:'Tüy Oltası',icon:'🪶',price:60,stars:0,slot:'toy',value:'feather',detail:'Zıplatan oyuncak.'},
 {id:'toyLaser',category:'look',kind:'durable',title:'Lazer Işığı',icon:'🔴',price:100,stars:50,slot:'toy',value:'laser',detail:'Asla yakalanamayan kırmızı nokta.'},
 {id:'treatTuna',category:'food',kind:'consumable',retired:true,title:'Ton Balıklı Ödül',icon:'🐟',price:25,stars:0,boost:10,detail:'Mutluluğa +10, altı saatte yavaşça azalır.'},
 {id:'treatCream',category:'food',kind:'consumable',retired:true,title:'Kedi Kreması',icon:'🥛',price:30,stars:0,boost:12,detail:'Mutluluğa +12, altı saatte yavaşça azalır.'},
 {id:'treatCatnip',category:'food',kind:'consumable',retired:true,title:'Taze Kedi Otu',icon:'🌿',price:40,stars:60,boost:18,detail:'Mutluluğa +18, altı saatte yavaşça azalır.'},
 {id:'giftLetter',category:'gift',kind:'consumable',title:'Mühürlü Mektup',icon:'💌',price:20,stars:0,gift:true,detail:'Partnerine notunla birlikte gider.'},
 {id:'giftRose',category:'gift',kind:'consumable',title:'Kırmızı Gül',icon:'🌹',price:30,stars:0,gift:true,detail:'Tek ama özenle seçilmiş.'},
 {id:'giftBalloon',category:'gift',kind:'consumable',title:'Kalp Balon',icon:'🎈',price:35,stars:0,gift:true,detail:'Evde partnerinin ekranında süzülür.'},
 {id:'giftChocolate',category:'gift',kind:'consumable',title:'Çikolata Kutusu',icon:'🍫',price:45,stars:40,gift:true,detail:'Paylaşılması beklenir.'},
]
export const SHOP_INDEX=Object.fromEntries(SHOP_ITEMS.map(i=>[i.id,i]))
