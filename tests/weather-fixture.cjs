module.exports=async function useClearWeather(page){
  const {weatherUrl}=await import('../src/operation/climate.js');
  await page.route(weatherUrl,route=>route.fulfill({json:{current:{weather_code:0}},headers:{'access-control-allow-origin':'*'}}));
  return weatherUrl;
};
