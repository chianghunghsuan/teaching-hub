// 實驗清單：sim/index.html 與網站首頁共用，新增實驗只要改這裡。
window.SIM_CATEGORY_NAMES = {
  "wave": "波動",
  "refraction": "折射",
  "physical": "物理光學",
  "imaging": "成像",
  "mechanics": "力學",
  "fluid": "流體",
  "thermal": "熱學",
  "electromagnetism": "電磁",
  "astronomy": "天文",
  "modern": "近代物理"
};
window.SIM_LABS = {
  wave: [
    ["standing","駐波疊加"],
    ["drive","同源橫波與縱波"],
    ["sound","揚聲器與麥克風"],
    ["doppler","都卜勒效應"],
    ["ripple","水波槽干涉"],
    ["wave2d","二維波動疊加"],
    ["huygens","惠更斯原理"],
    ["beats","拍頻"],
    ["aircolumn","空氣柱共鳴"],
    ["echo","山谷回聲"],
    ["bat","蝙蝠超音波定位"],
    ["wavereflect","波的反射與透射"]
  ],
  refraction: [
    ["refraction","折射與全反射"],
    ["mirage","海市蜃樓"],
    ["prism","稜鏡色散"],
    ["rainbow","彩虹"],
    ["brewster","布魯斯特角"],
    ["atmosphere","大氣散射與星光閃爍"],
    ["depth","視深：水中物體看起來變淺"]
  ],
  physical: [
    ["double","雙狹縫干涉"],
    ["single","單狹縫繞射"],
    ["film","薄膜干涉"],
    ["malus","偏振片與馬呂斯定律"]
  ],
  imaging: [
    ["mirror","面鏡成像"],
    ["lens","透鏡成像"],
    ["aberration","球面與拋物面聚焦"],
    ["planemirror","平面鏡成像：光路圖與最小鏡子"],
    ["reflection","鏡像文字"],
    ["optlever","光槓桿：放大微小的轉動"],
    ["trifold","多面鏡"],
    ["microscope","顯微鏡"],
    ["camera","相機對焦"],
    ["eye","眼睛成像"],
    ["pinhole","針孔成像"],
    ["shadow","影子：本影與半影"]
  ],
  mechanics: [
    ["circular","圓周運動與投影"],
    ["skater","滑冰者與角動量"],
    ["precession","角動量與進動"],
    ["pulley","滑輪組"],
    ["shm","單擺與簡諧運動"],
    ["projectile","拋體運動"],
    ["collision","碰撞與動量守恆"],
    ["incline","斜面與摩擦力"],
    ["coaster","雲霄飛車與能量守恆"],
    ["resonance","受迫振動與共振"],
    ["stacked","疊體與摩擦力"],
    ["connected","連體運動與繩張力"],
    ["banked","圓錐擺與傾斜彎道"],
    ["lever","力矩與槓桿平衡"],
    ["rolling","滾動競賽與轉動慣量"],
    ["river","相對運動：渡河"],
    ["drag","空氣阻力與終端速度"]
  ],
  fluid: [
    ["pressure","液體壓力與帕斯卡原理"],
    ["buoyancy","浮力與阿基米德原理"],
    ["floatshm","浮體上下振盪"]
  ],
  thermal: [
    ["gas","氣體分子運動與壓力"],
    ["phase","加熱曲線：比熱與潛熱"],
    ["heatmix","熱平衡與混合"],
    ["pv","理想氣體：P、V、n、T 與狀態圖"],
    ["brownian","布朗運動與擴散"]
  ],
  electromagnetism: [
    ["brake","磁煞車"],
    ["motor","直流馬達"],
    ["generator","交流發電機"],
    ["bell","自斷電電鈴"],
    ["selector","速度選擇器"],
    ["spectrometer","質譜儀"],
    ["cyclotron","粒子加速器（迴旋）"],
    ["lenz","冷次定律"],
    ["efield","電場與等位線"],
    ["circuit","串並聯電路"],
    ["wirefield","電流的磁效應"],
    ["transformer","變壓器"],
    ["rc","電容器充放電"],
    ["crt","電子束偏轉（示波管）"]
  ],
  astronomy: [
    ["retrograde","行星逆行"],
    ["kepler","克卜勒定律"],
    ["orbitdoppler","視向速度與都卜勒"],
    ["moonphase","月相"],
    ["seasons","四季成因"],
    ["tides","潮汐"],
    ["hubble","哈伯定律與宇宙膨脹"],
    ["eclipse","日食與月食"],
    ["satellite","人造衛星與宇宙速度"],
    ["parallax","恆星視差"]
  ],
  modern: [
    ["spectra","氣體放電光譜"],
    ["photoelectric","光電效應"],
    ["blackbody","黑體輻射"],
    ["decay","放射性衰變與半衰期"],
    ["cathode","陰極射線：電子的發現"],
    ["millikan","密立坎油滴實驗"],
    ["alphagold","α 粒子散射：發現原子核"],
    ["rutherford","拉塞福散射"],
    ["bohr","波耳模型與物質波"]
  ]
};
