#!/bin/bash
CERT_FOLDER=cert
P12_FILE=$CERT_FOLDER/testcert.p12
PEM_FILE=$CERT_FOLDER/certificate.pem
export P12_PASSWORD=nolas
PRIVATE_KEY=$CERT_FOLDER/private_key.pem
CSR_FILE=$CERT_FOLDER/csr.pem

mkdir -p $CERT_FOLDER
openssl genrsa -out $PRIVATE_KEY 2048
openssl req -new -key $PRIVATE_KEY -out $CSR_FILE
openssl x509 -req -days 365 -in $CSR_FILE -signkey $PRIVATE_KEY -out $PEM_FILE
openssl pkcs12 -export -out $P12_FILE -inkey $PRIVATE_KEY -in $PEM_FILE \
  -passout env:P12_PASSWORD -name "PDF Signer Test Certificate"