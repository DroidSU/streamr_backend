require( 'dotenv' ).config();
const express = require( 'express' );
const axios = require( 'axios' );
const cors = require( 'cors' );
const os = require( 'os' );

const app = express();
const port = process.env.PORT || 3000;

// Enable CORS for all origins
app.use( cors() );

// Request logging middleware
app.use( ( req, res, next ) => {
    const timestamp = new Date().toISOString();
    console.log( `\n[${ timestamp }] INCOMING REQUEST` );
    console.log( `Method: ${ req.method }` );
    console.log( `URL: ${ req.originalUrl }` );
    console.log( `Path: ${ req.path }` );
    console.log( `Query Params:`, req.query );

    // Capture the original res.json to log responses
    const originalJson = res.json.bind( res );
    res.json = function ( data ) {
        const responseTimestamp = new Date().toISOString();
        console.log( `\n[${ responseTimestamp }] OUTGOING RESPONSE` );
        console.log( `Status: ${ res.statusCode }` );
        console.log( `Response Data:`, JSON.stringify( data, null, 2 ) );
        console.log( '-------------------------------------------' );
        return originalJson( data );
    };

    // Also intercept error responses
    res.on( 'finish', () => {
        if ( !res.writableEnded && res.statusCode >= 400 ) {
            const errorTimestamp = new Date().toISOString();
            console.log( `\n[${ errorTimestamp }] ERROR RESPONSE` );
            console.log( `Status: ${ res.statusCode }` );
            console.log( '-------------------------------------------' );
        }
    } );

    next();
} );

// Simple cache to store API responses
let cache = {};

// GET /api/movies endpoint
app.get( '/api/movies', async ( req, res, next ) => {
    try {
        const page = parseInt( req.query.page ) || 1;
        const limit = parseInt( req.query.limit ) || 10;
        const query = req.query.query || 'nature';

        // Create cache key based on query, page and limit
        const cacheKey = `${ query }-${ page }-${ limit }`;

        // Check if data is cached
        if ( cache[ cacheKey ] ) {
            console.log( `[CACHE HIT] Returning cached data for key: ${ cacheKey }` );
            return res.json( cache[ cacheKey ] );
        }

        console.log( `[CACHE MISS] Fetching fresh data from Pexels API for: query="${ query }", page=${ page }, limit=${ limit }` );

        // Fetch data from Pexels Video API
        const response = await axios.get( `https://api.pexels.com/v1/videos/search?query=${ query }&page=${ page }&per_page=${ limit }`, {
            headers: {
                Authorization: process.env.PEXELS_API_KEY
            }
        } );

        console.log( `[API SUCCESS] Received ${ response.data.videos.length } videos from Pexels API` );

        // Map Pexels data to custom schema
        const videos = response.data.videos.map( video => ( {
            id: video.id,
            title: video.tags.length > 0 ? video.tags[ 0 ] : `Nature Video ${ video.id }`,
            description: video.tags.join( ', ' ),
            duration: video.duration,
            thumbnail_url: video.image,
            stream_url: video.video_files[ 0 ].link,
            resolution_quality: video.video_files[ 0 ].quality
        } ) );

        // Store in cache
        cache[ cacheKey ] = videos;
        console.log( `[CACHE STORED] Data cached for key: ${ cacheKey }` );

        // Return the mapped data
        res.json( videos );
    } catch ( err ) {
        console.log( `[ENDPOINT ERROR] Error in /api/movies: ${ err.message }` );
        next( err );
    }
} );

// Basic error handler middleware
app.use( ( err, req, res, next ) => {
    const errorTimestamp = new Date().toISOString();
    console.error( `\n[${ errorTimestamp }] ERROR CAUGHT` );
    console.error( `Error Message: ${ err.message }` );
    console.error( `Error Stack:`, err.stack );
    console.error( `Request URL: ${ req.originalUrl }` );
    console.error( '-------------------------------------------' );
    res.status( 500 ).json( { error: 'Internal Server Error', message: err.message } );
} );

// Start the server
app.listen( port, () => {
    // Get local IP address
    const interfaces = os.networkInterfaces();
    let ip = 'localhost';
    for ( let iface in interfaces ) {
        for ( let addr of interfaces[ iface ] ) {
            if ( addr.family === 'IPv4' && !addr.internal ) {
                ip = addr.address;
                break;
            }
        }
    }
    console.log( `Server running at http://${ ip }:${ port }` );
} );