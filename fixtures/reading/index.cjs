require('./lib/routes.cjs')(process.env.LIBRARY_FILE).listen(Number(process.env.PORT || 3020),'127.0.0.1')
