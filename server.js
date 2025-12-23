const express = require('express');
const multer = require('multer');
const JSZip = require('jszip');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// File upload configuration - larger file size for big websites
const upload = multer({
    dest: 'uploads/',
    limits: {
        fileSize: 100 * 1024 * 1024 // 100MB limit
    },
    fileFilter: (req, file, cb) => {
        if (file.mimetype === 'application/zip' || file.originalname.endsWith('.zip')) {
            cb(null, true);
        } else {
            cb(new Error('Only ZIP files are allowed'));
        }
    }
});

// Helper function to create slug from text
function slugify(text) {
    return text.toString()
        .toLowerCase()
        .trim()
        .replace(/\s+/g, '-')
        .replace(/[^\w\-]+/g, '')
        .replace(/\-\-+/g, '-')
        .replace(/^-+/, '')
        .replace(/-+$/, '');
}

// Helper function to format file size
function formatFileSize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}

// ============================================================================
// WORDPRESS THEME GENERATOR - MAIN FUNCTIONS
// ============================================================================

// Fix all asset paths in HTML for WordPress
function fixAssetPaths(content, assetsFolderName = 'assets') {
    let fixed = content;

    // Fix CSS links
    fixed = fixed.replace(/href\s*=\s*["']([^"']*\.css)["']/gi, (match, cssPath) => {
        if (cssPath.startsWith('http') || cssPath.startsWith('//') || cssPath.startsWith('https:')) {
            return match;
        }
        const cleanPath = cssPath.replace(/^\.\//, '');
        return `href="<?php echo get_template_directory_uri(); ?>/${assetsFolderName}/${cleanPath}"`;
    });

    // Fix JS links
    fixed = fixed.replace(/src\s*=\s*["']([^"']*\.js)["']/gi, (match, jsPath) => {
        if (jsPath.startsWith('http') || jsPath.startsWith('//') || jsPath.startsWith('https:')) {
            return match;
        }
        const cleanPath = jsPath.replace(/^\.\//, '');
        return `src="<?php echo get_template_directory_uri(); ?>/${assetsFolderName}/${cleanPath}"`;
    });

    // Fix image src links
    fixed = fixed.replace(/src\s*=\s*["']([^"']*\.(png|jpg|jpeg|gif|svg|webp|ico|webp))["']/gi, (match, imgPath) => {
        if (imgPath.startsWith('http') || imgPath.startsWith('//') || imgPath.startsWith('https:')) {
            return match;
        }
        const cleanPath = imgPath.replace(/^\.\//, '');
        return `src="<?php echo get_template_directory_uri(); ?>/${assetsFolderName}/${cleanPath}"`;
    });

    // Fix background images in inline styles
    fixed = fixed.replace(/url\s*\(\s*["']?([^"')]+)["']?\s*\)/gi, (match, urlPath) => {
        if (urlPath.startsWith('http') || urlPath.startsWith('//') || urlPath.startsWith('data:')) {
            return match;
        }
        const cleanPath = urlPath.replace(/^\.\//, '');
        return `url(<?php echo get_template_directory_uri(); ?>/${assetsFolderName}/${cleanPath})`;
    });

    // Fix anchor links for WordPress pages (about.html -> about)
    fixed = fixed.replace(/href\s*=\s*["']([^"']*\.html)["']/gi, (match, linkPath) => {
        if (linkPath.startsWith('http') || linkPath.startsWith('//') || linkPath.startsWith('#')) {
            return match;
        }
        const cleanLink = linkPath.replace(/^\.\//, '').replace('.html', '').replace('/index', '');
        return `href="<?php echo esc_url(home_url('/${cleanLink}')); ?>"`;
    });

    return fixed;
}

// Generate style.css - WordPress require this file
function generateStyleCss(themeName, description = 'Converted from static website') {
    const themeSlug = slugify(themeName);

    return `/*
Theme Name: ${themeName}
Theme URI: https://wordpress.org/themes/${themeSlug}
Author: Static2WP Converter
Author URI: https://static2wp.com
Description: ${description}
Version: 1.0
License: GNU General Public License v2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html
Text Domain: ${themeSlug}
Tags: custom-background, custom-logo, custom-menu, featured-images, threaded-comments, translation-ready
*/

/* Original theme styles preserved below */
`;
}

// Generate comprehensive functions.php
function generateFunctionsPhp(themeName, cssFiles, jsFiles, hasMenu = false) {
    const themeSlug = slugify(themeName);
    const safeThemeName = themeName.replace(/'/g, "\\'");

    let enqueueLines = [];

    // Enqueue CSS files with unique handles
    for (const cssFile of cssFiles) {
        const baseName = path.basename(cssFile.name, '.css');
        const handle = `${themeSlug}-${baseName.replace(/[^a-z0-9-]/g, '-')}`;
        enqueueLines.push(`    wp_enqueue_style('${handle}', get_template_directory_uri() . '/assets/${cssFile.name}', array(), '1.0');`);
    }

    // Enqueue JS files with dependencies
    for (const jsFile of jsFiles) {
        const baseName = path.basename(jsFile.name, '.js');
        const handle = `${themeSlug}-${baseName.replace(/[^a-z0-9-]/g, '-')}`;
        const deps = hasMenu ? "['jquery']" : '[]';
        enqueueLines.push(`    wp_enqueue_script('${handle}', get_template_directory_uri() . '/assets/${jsFile.name}', ${deps}, '1.0', true);`);
    }

    return `<?php
/**
 * ${safeThemeName} functions and definitions
 *
 * @package ${safeThemeName}
 */

// Prevent direct access
if (!defined('ABSPATH')) {
    exit;
}

// Theme version
define('${themeSlug.toUpperCase()}_VERSION', '1.0');

/**
 * Enqueue scripts and styles
 */
function ${themeSlug}_scripts() {
${enqueueLines.join('\n')}

// Add Google Fonts if needed
// wp_enqueue_style('${themeSlug}-fonts', 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap', array(), '1.0');
}
add_action('wp_enqueue_scripts', '${themeSlug}_scripts');

/**
 * Theme setup
 */
function ${themeSlug}_setup() {
    // Add title tag support (required for SEO)
    add_theme_support('title-tag');

    // Add automatic feed links
    add_theme_support('automatic-feed-links');

    // Add featured images
    add_theme_support('post-thumbnails');

    // Add HTML5 support
    add_theme_support('html5', array(
        'search-form',
        'comment-form',
        'comment-list',
        'gallery',
        'caption',
        'widgets',
    ));

    // Register primary menu
    if (has_nav_menu('primary')) {
        register_nav_menus(array(
            'primary' => __('Primary Menu', '${themeSlug}'),
        ));
    }

    // Add custom logo support
    add_theme_support('custom-logo', array(
        'height'      => 100,
        'width'       => 400,
        'flex-height' => true,
        'flex-width'  => true,
    ));

    // Add custom background
    add_theme_support('custom-background', array(
        'default-color' => 'ffffff',
        'default-image' => '',
    ));
}
add_action('after_setup_theme', '${themeSlug}_setup');

/**
 * Register widget areas
 */
function ${themeSlug}_widgets_init() {
    register_sidebar(array(
        'name'          => __('Sidebar', '${themeSlug}'),
        'id'            => 'sidebar-1',
        'description'   => __('Add widgets here for sidebar.', '${themeSlug}'),
        'before_widget' => '<section id="%1$s" class="widget %2$s">',
        'after_widget'  => '</section>',
        'before_title'  => '<h2 class="widget-title">',
        'after_title'   => '</h2>',
    ));

    // Footer widgets
    register_sidebar(array(
        'name'          => __('Footer', '${themeSlug}'),
        'id'            => 'footer-1',
        'description'   => __('Add widgets here for footer area.', '${themeSlug}'),
        'before_widget' => '<div id="%1$s" class="footer-widget %2$s">',
        'after_widget'  => '</div>',
        'before_title'  => '<h3 class="footer-widget-title">',
        'after_title'   => '</h3>',
    ));
}
add_action('widgets_init', '${themeSlug}_widgets_init');

/**
 * Fallback menu when no menu is assigned
 */
function ${themeSlug}_fallback_menu() {
    echo '<ul class="primary-menu fallback-menu">';
    wp_list_pages(array(
        'depth'     => 2,
        'title_li'  => '',
        'container' => '',
    ));
    echo '</ul>';
}

/**
 * Add custom body classes
 */
function ${themeSlug}_body_classes($classes) {
    $classes[] = '${themeSlug}-theme';
    return $classes;
}
add_filter('body_class', '${themeSlug}_body_classes');

/**
 * WordPress cleanup and security
 */
remove_action('wp_head', 'wp_generator');
remove_action('wp_head', 'rsd_link');
remove_action('wp_head', 'wlwmanifest_link');

/**
 * Excerpt more text
 */
function ${themeSlug}_excerpt_more($more) {
    return ' &hellip;';
}
add_filter('excerpt_more', '${themeSlug}_excerpt_more');
`;
}

// Convert HTML filename to WordPress template filename
function htmlFileToPhpFileName(htmlName) {
    const name = htmlName.toLowerCase();

    // Handle special cases
    if (name === 'index.html') return 'index.php';
    if (name === 'front-page.html' || name === 'home.html') return 'front-page.php';
    if (name === 'single.html' || name === 'post.html') return 'single.php';
    if (name === 'page.html') return 'page.php';
    if (name === 'archive.html' || name === 'blog.html') return 'archive.php';
    if (name === '404.html') return '404.php';
    if (name === 'search.html') return 'search.php';

    // Handle named pages: about.html -> page-about.php
    if (name.endsWith('.html')) {
        const baseName = name.replace('.html', '');
        if (['css', 'js', 'images', 'img', 'assets', 'fonts'].includes(baseName)) {
            return null;
        }
        return `page-${baseName}.php`;
    }

    return null;
}

// Extract header, main content, and footer from HTML
function extractHeaderFooter(htmlContent) {
    let headerContent = '';
    let footerContent = '';
    let mainContent = htmlContent;

    // Find </header> tag
    const headerEndMatch = htmlContent.match(/<\/header>/i);
    const headerEndIndex = headerEndMatch ? htmlContent.indexOf(headerEndMatch[0]) + headerEndMatch[0].length : -1;

    // Find <footer> tag
    const footerStartMatch = htmlContent.match(/<footer[\s>]/i);
    const footerStartIndex = footerStartMatch ? htmlContent.indexOf(footerStartMatch[0]) : -1;

    // Find </nav> tag as alternative header boundary
    const navEndMatch = htmlContent.match(/<\/nav>/i);
    const navEndIndex = navEndMatch ? htmlContent.indexOf(navEndMatch[0]) + navEndMatch[0].length : -1;

    // Find <body> tag
    const bodyStartMatch = htmlContent.match(/<body[^>]*>/i);
    const bodyStartIndex = bodyStartMatch ? htmlContent.indexOf(bodyStartMatch[0]) + bodyStartMatch[0].length : 0;

    // Find </body> tag
    const bodyEndMatch = htmlContent.match(/<\/body>/i);
    const bodyEndIndex = bodyEndMatch ? htmlContent.indexOf(bodyEndMatch[0]) : -1;

    // Determine header boundary
    const headerBoundary = headerEndIndex > -1 ? headerEndIndex : (navEndIndex > -1 ? navEndIndex : bodyStartIndex);

    if (headerBoundary > 0 && headerBoundary < htmlContent.length) {
        headerContent = htmlContent.substring(0, headerBoundary);
        mainContent = htmlContent.substring(headerBoundary);
    } else if (bodyStartIndex > 0) {
        headerContent = htmlContent.substring(0, bodyStartIndex);
        mainContent = htmlContent.substring(bodyStartIndex, bodyEndIndex > -1 ? bodyEndIndex : mainContent.length);
    }

    // Determine footer boundary
    if (footerStartIndex > -1) {
        footerContent = htmlContent.substring(footerStartIndex);
        if (mainContent.includes(footerContent)) {
            mainContent = mainContent.replace(footerContent, '');
        }
    } else if (bodyEndIndex > -1) {
        footerContent = htmlContent.substring(bodyEndIndex);
        mainContent = htmlContent.substring(headerBoundary > 0 ? headerBoundary : 0, bodyEndIndex);
    }

    return {
        header: headerContent,
        footer: footerContent,
        content: mainContent
    };
}

// Generate header.php with WordPress hooks
function generateHeaderPhp(themeName, originalHeader, hasMenu = false) {
    const themeSlug = slugify(themeName);
    let header = originalHeader;

    // Remove DOCTYPE
    header = header.replace(/<!DOCTYPE[^>]*>/i, '');

    // Add WordPress head actions
    if (!header.includes('wp_head')) {
        header = header.replace(/<\/head>/i, '<?php wp_head(); ?>\n</head>');
    }

    // Add body_class if not present
    if (!header.includes('body_class')) {
        header = header.replace(/<body[\s>]/i, '<body <?php body_class(); ?>');
    }

    // Add language attributes
    if (!header.includes('language_attributes')) {
        header = header.replace(/<html[^>]*>/i, '<html <?php language_attributes(); ?>>');
    }

    return `<?php
/**
 * The header for our theme
 *
 * @package ${themeName}
 */

?><!DOCTYPE html>
<html <?php language_attributes(); ?>>
<head>
    <meta charset="<?php bloginfo('charset'); ?>">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <?php wp_head(); ?>
</head>

<body <?php body_class(); ?>>
<div class="site-wrapper">
<?php do_action('${themeSlug}_before_header'); ?>

<header class="site-header">
    <div class="header-container">
        <div class="site-branding">
            <?php
            if (has_custom_logo()) {
                the_custom_logo();
            } else {
                echo '<a href="' . esc_url(home_url('/')) . '" class="site-title">' . esc_html(get_bloginfo('name')) . '</a>';
            }
            ?>
        </div>

        <nav class="main-navigation">
            <?php
            if (has_nav_menu('primary')) {
                wp_nav_menu(array(
                    'theme_location' => 'primary',
                    'container'      => false,
                    'menu_class'     => 'primary-menu',
                    'fallback_cb'    => '${themeSlug}_fallback_menu',
                ));
            } else {
                echo '<ul class="primary-menu">';
                wp_list_pages(array(
                    'depth'    => 2,
                    'title_li' => '',
                    'container' => '',
                ));
                echo '</ul>';
            }
            ?>
        </nav>
    </div>
</header>

<?php do_action('${themeSlug}_after_header'); ?>

<main class="site-main">
`;
}

// Generate footer.php with WordPress hooks
function generateFooterPhp(themeName, originalFooter) {
    const themeSlug = slugify(themeName);
    let footer = originalFooter;

    // Ensure footer has wp_footer
    if (!footer.includes('wp_footer')) {
        footer = footer.replace(/<\/body>/i, '<?php wp_footer(); ?>\n</body>');
    }

    return `<?php
/**
 * The footer for our theme
 *
 * @package ${themeName}
 */

?>

</main>

<?php do_action('${themeSlug}_before_footer'); ?>

<footer class="site-footer">
    <div class="footer-container">
        <div class="footer-content">
            <p>&copy; <?php echo esc_html(date('Y')); ?> <?php bloginfo('name'); ?>.
            <?php esc_html_e('All rights reserved.', '${themeSlug}'); ?></p>
        </div>
    </div>
</footer>

<?php do_action('${themeSlug}_after_footer'); ?>

</div>

<?php wp_footer(); ?>
</body>
</html>`;
}

// Generate index.php as fallback template
function generateIndexPhp(themeName) {
    const themeSlug = slugify(themeName);

    return `<?php
/**
 * The main template file
 *
 * @package ${themeName}
 */

get_header();
?>

<div class="content-area">
    <?php if (have_posts()) : ?>
        <?php while (have_posts()) : the_post(); ?>
            <article id="post-<?php the_ID(); ?>" <?php post_class(); ?>>
                <?php if (has_post_thumbnail()) : ?>
                    <div class="post-thumbnail">
                        <?php the_post_thumbnail('large', array('class' => 'featured-image')); ?>
                    </div>
                <?php endif; ?>

                <header class="entry-header">
                    <?php the_title('<h1 class="entry-title">', '</h1>'); ?>
                </header>

                <div class="entry-content">
                    <?php the_content(); ?>
                </div>
            </article>
        <?php endwhile; ?>
    <?php else : ?>
        <p><?php esc_html_e('No content found.', '${themeSlug}'); ?></p>
    <?php endif; ?>
</div>

<?php get_footer(); ?>
`;
}

// Generate page.php template
function generatePagePhp(themeName) {
    const themeSlug = slugify(themeName);

    return `<?php
/**
 * The template for displaying pages
 *
 * @package ${themeName}
 */

get_header();
?>

<div class="page-container">
    <?php while (have_posts()) : the_post(); ?>
        <article id="post-<?php the_ID(); ?>" <?php post_class(); ?>>
            <header class="page-header">
                <?php the_title('<h1 class="page-title">', '</h1>'); ?>
            </header>

            <?php if (has_post_thumbnail()) : ?>
                <div class="page-thumbnail">
                    <?php the_post_thumbnail('large', array('class' => 'featured-image')); ?>
                </div>
            <?php endif; ?>

            <div class="page-content">
                <?php the_content(); ?>
            </div>

            <?php
            if (comments_open() || get_comments_number()) :
                comments_template();
            endif;
            ?>
        </article>
    <?php endwhile; ?>
</div>

<?php get_footer(); ?>
`;
}

// Generate single.php template
function generateSinglePhp(themeName) {
    const themeSlug = slugify(themeName);

    return `<?php
/**
 * The template for displaying single posts
 *
 * @package ${themeName}
 */

get_header();
?>

<div class="single-container">
    <?php while (have_posts()) : the_post(); ?>
        <article id="post-<?php the_ID(); ?>" <?php post_class(); ?>>
            <header class="entry-header">
                <?php the_title('<h1 class="entry-title">', '</h1>'); ?>

                <div class="entry-meta">
                    <span class="posted-on">
                        <?php printf(esc_html__('Posted on %s', '${themeSlug}'), get_the_date()); ?>
                    </span>
                    <span class="byline">
                        <?php printf(esc_html__('by %s', '${themeSlug}'), get_the_author()); ?>
                    </span>
                </div>
            </header>

            <?php if (has_post_thumbnail()) : ?>
                <div class="post-thumbnail">
                    <?php the_post_thumbnail('large', array('class' => 'featured-image')); ?>
                </div>
            <?php endif; ?>

            <div class="entry-content">
                <?php the_content(); ?>
            </div>

            <footer class="entry-footer">
                <?php
                $categories = get_the_category();
                if (!empty($categories)) {
                    echo '<span class="cat-links">';
                    esc_html_e('Categories: ', '${themeSlug}');
                    echo '</span>';
                }
                ?>
            </footer>

            <?php
            the_post_navigation(array(
                'prev_text' => __('Previous', '${themeSlug}'),
                'next_text' => __('Next', '${themeSlug}'),
            ));

            if (comments_open() || get_comments_number()) {
                comments_template();
            }
            ?>
        </article>
    <?php endwhile; ?>
</div>

<?php get_footer(); ?>
`;
}

// Generate 404.php template
function generate404Php(themeName) {
    const themeSlug = slugify(themeName);

    return `<?php
/**
 * The template for displaying 404 pages (Not Found)
 *
 * @package ${themeName}
 */

get_header();
?>

<div class="error-404-container">
    <div class="error-404-content">
        <h1 class="error-404-title"><?php esc_html_e('404', '${themeSlug}'); ?></h1>
        <h2 class="error-404-heading"><?php esc_html_e('Page Not Found', '${themeSlug}'); ?></h2>
        <p class="error-404-message">
            <?php esc_html_e('The page you are looking for does not exist.', '${themeSlug}'); ?>
        </p>

        <div class="error-404-search">
            <?php get_search_form(); ?>
        </div>

        <p class="error-404-back">
            <a href="<?php echo esc_url(home_url('/')); ?>">
                <?php esc_html_e('Go back to homepage', '${themeSlug}'); ?>
            </a>
        </p>
    </div>
</div>

<?php get_footer(); ?>
`;
}

// Process HTML content and add WordPress hooks
function processHtmlContent(htmlContent, themeName) {
    let content = htmlContent;

    // Add wp_head before </head>
    if (!content.toLowerCase().includes('wp_head')) {
        content = content.replace(/<\/head>/i, '<?php wp_head(); ?>\n</head>');
    }

    // Add wp_footer before </body>
    if (!content.toLowerCase().includes('wp_footer')) {
        content = content.replace(/<\/body>/i, '<?php wp_footer(); ?>\n</body>');
    }

    return content;
}

// ============================================================================
// API ENDPOINT
// ============================================================================

app.post('/api/convert', upload.single('file'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({
                error: 'No file uploaded',
                message: 'Please upload a ZIP file containing your static website'
            });
        }

        console.log('='.repeat(50));
        console.log('Static2WP Converter - Starting conversion');
        console.log('='.repeat(50));
        console.log('Input file:', req.file.originalname);
        console.log('File size:', formatFileSize(req.file.size));

        // Read the uploaded ZIP file
        const zipData = fs.readFileSync(req.file.path);
        const inputZip = await JSZip.loadAsync(zipData);

        // Create output ZIP
        const outputZip = new JSZip();

        // Get theme name from filename
        const themeName = slugify(req.file.originalname.replace(/\.zip$/i, ''))
            .replace(/-theme$/, '')
            .replace(/-export$/, '');
        
        const themeNameDisplay = themeName.split('-')
            .map(word => word.charAt(0).toUpperCase() + word.slice(1))
            .join(' ');

        console.log('Theme name:', themeName);

        // Extract all files from input ZIP
        const files = [];
        const entries = Object.keys(inputZip.files);

        for (const entryName of entries) {
            const file = inputZip.files[entryName];
            if (!file.dir && 
                !entryName.includes('/.') && 
                !entryName.includes('__MACOSX') &&
                !entryName.startsWith('.')) {
                const content = await file.async('string');
                files.push({
                    name: entryName,
                    content: content
                });
            }
        }

        console.log('Total files extracted:', files.length);

        // Find HTML files
        const htmlFiles = files.filter(f => f.name.toLowerCase().endsWith('.html') && !f.name.toLowerCase().includes('/.'));

        if (htmlFiles.length === 0) {
            fs.unlinkSync(req.file.path);
            return res.status(400).json({
                error: 'No HTML files found',
                message: 'No HTML files were found in the ZIP. Please upload a valid static website export.'
            });
        }

        console.log('HTML files found:', htmlFiles.length);

        // Separate assets from HTML
        const assetFiles = files.filter(f => !f.name.toLowerCase().endsWith('.html'));
        const cssFiles = assetFiles.filter(f => f.name.toLowerCase().endsWith('.css'));
        const jsFiles = assetFiles.filter(f => f.name.toLowerCase().endsWith('.js'));

        console.log('CSS files:', cssFiles.length);
        console.log('JS files:', jsFiles.length);

        // Create theme folder structure
        const themeFolder = outputZip.folder(themeName);
        const assetsFolder = themeFolder.folder('assets');

        // Copy all assets to assets folder
        for (const asset of assetFiles) {
            const fileName = path.basename(asset.name);
            if (!fileName.startsWith('.') && fileName.length > 0) {
                assetsFolder.file(fileName, asset.content);
            }
        }

        console.log('Assets copied to theme folder');

        // Add WordPress required files
        console.log('Generating style.css...');
        themeFolder.file('style.css', generateStyleCss(themeNameDisplay));

        console.log('Generating functions.php...');
        themeFolder.file('functions.php', generateFunctionsPhp(themeNameDisplay, cssFiles, jsFiles, true));

        // Process HTML files
        console.log('Processing HTML files...');
        const processedFiles = [];
        
        for (const htmlFile of htmlFiles) {
            console.log('  Processing:', htmlFile.name);

            // Fix asset paths
            const fixedContent = fixAssetPaths(htmlFile.content, 'assets');

            // Convert to PHP filename
            const phpFileName = htmlFileToPhpFileName(htmlFile.name);

            if (phpFileName) {
                // Add WordPress hooks
                const processedContent = processHtmlContent(fixedContent, themeName);

                themeFolder.file(phpFileName, processedContent);
                processedFiles.push(phpFileName);
                console.log('    -> Created:', phpFileName);
            }
        }

        // Extract header and footer from first HTML file
        const mainHtmlFile = htmlFiles.find(f => f.name.toLowerCase() === 'index.html') || htmlFiles[0];
        console.log('Using main file:', mainHtmlFile.name);

        const { header, footer } = extractHeaderFooter(mainHtmlFile.content);

        if (header) {
            console.log('Generating header.php...');
            const headerContent = fixAssetPaths(header, 'assets');
            themeFolder.file('header.php', generateHeaderPhp(themeNameDisplay, headerContent, true));
        }

        if (footer) {
            console.log('Generating footer.php...');
            const footerContent = fixAssetPaths(footer, 'assets');
            themeFolder.file('footer.php', generateFooterPhp(themeNameDisplay, footerContent));
        }

        // Generate additional WordPress templates
        if (!processedFiles.includes('index.php')) {
            console.log('Generating index.php...');
            themeFolder.file('index.php', generateIndexPhp(themeNameDisplay));
        }

        if (!processedFiles.includes('page.php')) {
            console.log('Generating page.php...');
            themeFolder.file('page.php', generatePagePhp(themeNameDisplay));
        }

        if (!processedFiles.includes('single.php')) {
            console.log('Generating single.php...');
            themeFolder.file('single.php', generateSinglePhp(themeNameDisplay));
        }

        console.log('Generating 404.php...');
        themeFolder.file('404.php', generate404Php(themeNameDisplay));

        // Generate screenshot
        console.log('Generating screenshot.png...');
        const screenshot = Buffer.from(
            'iVBORw0KGgoAAAANSUhEUgAAB4AAAAKgCAYAAACo4c7kAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAADsMAAA7DAcdvqGQAAABNSURBVHhe7cExAQAAAMKg9U9tCy+gAAAAAAAAAAAAAAAA4I4BJbAAcv+PwAAAAAElFTkSuQmCC',
            'base64'
        );
        themeFolder.file('screenshot.png', screenshot);

        // Generate the output ZIP
        console.log('Generating output ZIP...');
        const outputBuffer = await outputZip.generateAsync({
            type: 'nodebuffer',
            compression: 'DEFLATE',
            compressionOptions: { level: 6 }
        });

        console.log('Output ZIP size:', formatFileSize(outputBuffer.length));
        console.log('='.repeat(50));
        console.log('Conversion complete!');
        console.log('='.repeat(50));

        // Set headers for download
        res.setHeader('Content-Type', 'application/zip');
        res.setHeader('Content-Disposition', `attachment; filename="${themeName}-wordpress-theme.zip"`);
        res.setHeader('Content-Length', outputBuffer.length);

        // Clean up uploaded file
        fs.unlinkSync(req.file.path);

        // Send the ZIP
        res.send(outputBuffer);

    } catch (error) {
        console.error('ERROR:', error.message);
        console.error(error.stack);

        if (req.file && req.file.path && fs.existsSync(req.file.path)) {
            fs.unlinkSync(req.file.path);
        }

        res.status(500).json({
            error: 'Conversion failed',
            message: 'An error occurred while converting the website. Please try again with a different file.'
        });
    }
});

// Health check endpoint
app.get('/api/health', (req, res) => {
    res.json({ 
        status: 'ok', 
        service: 'Static2WP Converter',
        timestamp: new Date().toISOString() 
    });
});

// Start server
app.listen(PORT, () => {
    console.log('='.repeat(50));
    console.log('Static2WP Server Started');
    console.log('='.repeat(50));
    console.log(`Server running on port ${PORT}`);
    console.log(`API endpoint: POST /api/convert`);
    console.log(`Upload a ZIP file to convert it to WordPress theme`);
    console.log('='.repeat(50));
});
