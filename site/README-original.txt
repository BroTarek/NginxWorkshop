DevOps Diploma website - Nginx training files

Pages: index.html, about.html, contents.html, contact.html, 404.html
Stylesheet: assets/style.css

Instructor: Madonna Zareef
Diploma contents: Linux, Nginx, Ansible, Docker, Kubernetes, AWS, Git, CI/CD, Terraform.

Suggested web root: /var/www/devops-diploma

Nginx server block (/etc/nginx/conf.d/devops-diploma.conf):
server {
    listen 80;
    server_name devops.local;
    root /var/www/devops-diploma;
    index index.html;

    location / {
        try_files $uri $uri/ =404;
    }

    error_page 404 /404.html;
}

Validate and reload:
sudo nginx -t
sudo systemctl reload nginx

Add the Nginx server IP and devops.local to the client's hosts file for name-based testing.

Home page also displays Instant Academy branding and the 21 DevOps Diploma student names.
