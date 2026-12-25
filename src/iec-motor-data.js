/* Motor data for IEC 60947-4-1: Annex G Table G.1 guide values of rated
 * operational currents (horsepower rows) and Table 2 trip classes of overload
 * relays. Transcribed from the standard. The horsepower rows are guide values
 * for switching devices, not a substitute for the motor nameplate. */
(function(){
'use strict';
var hp=["1/2","3/4","1","1-1/2","2","3","5","7-1/2","10","15","20","25","30","40","50","60","75","100","125","150","200","250","300","350","400","450","500"];
(typeof window!=='undefined'?window:globalThis).EAIecMotorData = {
 "status":"tables transcribed from IEC 60947-4-1",
 "threePhase":{
  "hp":hp,
  "columns":{
   "115":[4.4,6.4,8.4,12.0,13.6,19.2,30.4,44,56,84,108,136,160,208,260,null,null,null,null,null,null,null,null,null,null,null,null],
   "200":[2.5,3.7,4.8,6.9,7.8,11.0,17.5,25.3,32.2,48.3,62.1,78.2,92,120,150,177,221,285,359,414,552,null,null,null,null,null,null],
   "208":[2.4,3.5,4.6,6.6,7.5,10.6,16.7,24.2,30.8,46.2,59.4,74.8,88,114,143,169,211,273,343,396,528,null,null,null,null,null,null],
   "230":[2.2,3.2,4.2,6.0,6.8,9.6,15.2,22,28,42,54,68,80,104,130,154,192,248,312,360,480,604,722,828,954,1030,1180],
   "460":[1.1,1.6,2.1,3.0,3.4,4.8,7.6,11,14,21,27,34,40,52,65,77,96,124,156,180,240,302,361,414,477,515,590],
   "575":[0.9,1.3,1.7,2.4,2.7,3.9,6.1,9,11,17,22,27,32,41,52,62,77,99,125,144,192,242,289,336,382,412,472]
  }
 },
 "tripClasses":{
  "2":{"D":null,"E":"Tp ≤ 2 с"},
  "3":{"D":null,"E":"2 < Tp ≤ 3 с"},
  "5":{"D":"0,5 < Tp ≤ 5 с","E":"3 < Tp ≤ 5 с"},
  "10A":{"D":"2 < Tp ≤ 10 с","E":null},
  "10":{"D":"4 < Tp ≤ 10 с","E":"5 < Tp ≤ 10 с"},
  "20":{"D":"6 < Tp ≤ 20 с","E":"10 < Tp ≤ 20 с"},
  "30":{"D":"9 < Tp ≤ 30 с","E":"20 < Tp ≤ 30 с"},
  "40":{"D":null,"E":"30 < Tp ≤ 40 с"}
 },
 "rules":{
  "conductor":100,
  "coordination":["1","2"]
 }
};
})();
