// Genera sistema-electoral/css/tailwind.css (solo las clases que se usan) para no depender de internet.
module.exports = {
    content: ['./sistema-electoral/index.html', './sistema-electoral/js/**/*.js'],
    theme: { extend: {} },
    plugins: []
};
