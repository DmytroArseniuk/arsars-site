    function api(path, options) {
      const opts = options ? Object.assign({}, options) : {};
      opts.headers = authHeaders(opts.headers);
      showBusy();
      return fetch(path, opts).then(function (res) {
        finishStatus(res.ok);
        return res;
      }, function (error) {
        finishStatus(false);
        throw error;
      });
    }
